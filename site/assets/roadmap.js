// The feature board on roadmap.html.
//
// Every issue in the program's repository is a row here: a feature request when
// it carries the "enhancement" label, which the Feature request form sets, and a
// reported problem otherwise. Three things on the issue say where it stands, and
// nothing has to be edited on this site:
//
//   milestone  the version it is planned for, and the group it is listed in
//   assignee   somebody is working on it, and who
//   closed     it is done
//
// Inside a group the order is the number of 👍. Voting happens on GitHub: this
// page has no server and no login, so it can show a vote but not cast one.
//
// Without JavaScript, or when GitHub does not answer, the section keeps its
// paragraph and its link to the same list on GitHub.

(function () {
  'use strict';

  var board = document.getElementById('board');
  if (!board) return;

  // The search rather than the plain issue list, because the list counts every
  // pull request too, and those would use up the pages.
  var API = 'https://api.github.com/search/issues?q=repo:J000K3R/probeglass+is:issue&sort=updated&per_page=100&page=';
  var MAX_PAGES = 5;
  var CACHE_KEY = 'pg-board';
  // Short, so that a reader who comes back from voting soon sees it, and long
  // enough to stay inside the ten searches a minute GitHub gives each address.
  var CACHE_MS = 120000;
  var SUMMARY_LENGTH = 180;

  var MAX_SHIPPED = 10;

  var STATUS = {
    open: { name: 'Open for votes', chip: 'proposal' },
    planned: { name: 'Planned', chip: 'out' },
    progress: { name: 'In progress', chip: 'next' },
    done: { name: 'Done', chip: 'done' },
  };

  // GitHub's other reactions, shown beside the vote but not counted in it: one
  // person can leave all of them, and only 👍 is one per person and means yes.
  var REACTIONS = [
    ['heart', '❤️', 'heart'],
    ['rocket', '🚀', 'rocket'],
    ['hooray', '🎉', 'hooray'],
    ['eyes', '👀', 'eyes'],
    ['laugh', '😄', 'laugh'],
    ['confused', '😕', 'confused'],
    ['-1', '👎', 'thumbs down'],
  ];

  var groups = document.getElementById('board-groups');
  var note = document.getElementById('board-note');

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // --- from an issue to a row --------------------------------------------

  function statusOf(issue) {
    if (issue.state === 'closed') {
      // Closed as not planned or as a duplicate: not on the board.
      return issue.state_reason === 'completed' ? 'done' : null;
    }
    if (issue.assignees && issue.assignees.length) return 'progress';
    return issue.milestone ? 'planned' : 'open';
  }

  // The first paragraph under the form's first heading, as plain text.
  function summaryOf(body) {
    var paragraph = (body || '')
      .replace(/\r/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .split(/\n\s*\n/)
      .map(function (part) { return part.replace(/^#+ .*(\n|$)/, '').trim(); })
      .filter(function (part) { return part && part !== '_No response_'; })[0] || '';
    var text = paragraph
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length <= SUMMARY_LENGTH) return text;
    return text.slice(0, SUMMARY_LENGTH).replace(/\s+\S*$/, '') + ' …';
  }

  function toItem(issue) {
    var reactions = {};
    REACTIONS.forEach(function (reaction) {
      reactions[reaction[0]] = (issue.reactions && issue.reactions[reaction[0]]) || 0;
    });
    return {
      number: issue.number,
      title: issue.title.replace(/^\s*\[(feature|bug)\]:?\s*/i, '') || issue.title,
      summary: summaryOf(issue.body),
      status: statusOf(issue),
      feature: issue.labels.some(function (label) { return label.name === 'enhancement'; }),
      votes: (issue.reactions && issue.reactions['+1']) || 0,
      reactions: reactions,
      comments: issue.comments || 0,
      closedAt: issue.closed_at || '',
      people: (issue.assignees || []).map(function (person) {
        return { login: person.login, avatar: person.avatar_url };
      }),
      milestone: issue.milestone && {
        title: issue.milestone.title,
        open: issue.milestone.state === 'open',
        due: issue.milestone.due_on,
      },
    };
  }

  function toItems(issues) {
    return issues
      .map(toItem)
      .filter(function (item) { return item.status; })
      .sort(function (a, b) { return b.votes - a.votes || b.number - a.number; });
  }

  // --- drawing -----------------------------------------------------------

  function personLink(person) {
    var link = el('a', 'board-person');
    link.href = 'https://github.com/' + encodeURIComponent(person.login);
    if (/^https:\/\/avatars\.githubusercontent\.com\//.test(person.avatar || '')) {
      var image = el('img');
      image.src = person.avatar;
      image.alt = '';
      image.width = 20;
      image.height = 20;
      link.appendChild(image);
    }
    link.appendChild(el('span', 'sr-only', 'Assigned to '));
    link.appendChild(document.createTextNode(person.login));
    return link;
  }

  function row(item) {
    var url = 'https://github.com/J000K3R/probeglass/issues/' + item.number;
    var status = STATUS[item.status];
    var statusName = item.status === 'open' && !item.feature ? 'Reported' : status.name;
    var li = el('li', 'board-item');

    var done = item.status === 'done';
    var vote = el(done ? 'span' : 'a', 'board-vote');
    var thumb = el('span', 'board-thumb', '👍');
    thumb.setAttribute('aria-hidden', 'true');
    vote.appendChild(thumb);
    vote.appendChild(el('strong', '', String(item.votes)));
    vote.appendChild(el('span', 'sr-only', item.votes === 1 ? ' vote' : ' votes'));
    if (!done) {
      vote.href = url;
      vote.appendChild(el('span', 'board-vote-label', item.feature ? 'Vote' : 'Me too'));
      vote.appendChild(el('span', 'sr-only', ' for ' + item.title + ' on GitHub'));
    }
    li.appendChild(vote);

    var body = el('div', 'board-body');
    var title = el('h4');
    var link = el('a', '', item.title);
    link.href = url;
    title.appendChild(link);
    body.appendChild(title);
    if (item.summary) body.appendChild(el('p', '', item.summary));

    var meta = el('div', 'board-meta');
    meta.appendChild(el('span', 'roadmap-chip roadmap-chip--' + status.chip, statusName));
    if (!item.feature) meta.appendChild(el('span', '', 'Bug'));
    item.people.forEach(function (person) { meta.appendChild(personLink(person)); });
    REACTIONS.forEach(function (reaction) {
      var count = item.reactions[reaction[0]];
      if (!count) return;
      var chip = el('span', 'board-reaction');
      var emoji = el('span', '', reaction[1]);
      emoji.setAttribute('role', 'img');
      emoji.setAttribute('aria-label', reaction[2]);
      chip.appendChild(emoji);
      chip.appendChild(document.createTextNode(' ' + count));
      meta.appendChild(chip);
    });
    if (item.comments) meta.appendChild(el('span', '', item.comments + (item.comments === 1 ? ' comment' : ' comments')));
    if (item.milestone && !item.milestone.open) meta.appendChild(el('span', '', 'in ' + item.milestone.title));
    meta.appendChild(el('span', '', '#' + item.number));
    body.appendChild(meta);

    li.appendChild(body);
    return li;
  }

  function group(title, about, rows) {
    var section = el('div', 'board-group');
    var head = el('div', 'board-group-head');
    head.appendChild(el('h3', '', title));
    if (about) head.appendChild(el('span', '', about));
    section.appendChild(head);
    var list = el('ol', 'board-list');
    rows.forEach(function (item) { list.appendChild(row(item)); });
    section.appendChild(list);
    groups.appendChild(section);
    return section;
  }

  // A version that is not out yet: how far it is, and when, if a date is set.
  function versionGroup(title, rows) {
    var done = rows.filter(function (item) { return item.status === 'done'; }).length;
    var about = done + ' of ' + rows.length + ' done';
    var due = rows[0].milestone.due;
    if (due) {
      about += ', planned for ' + new Date(due).toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
      });
    }
    var section = group(title, about, rows);
    var bar = el('div', 'board-progress');
    bar.setAttribute('aria-hidden', 'true');
    var fill = el('span');
    fill.style.width = (100 * done) / rows.length + '%';
    bar.appendChild(fill);
    section.insertBefore(bar, section.lastChild);
  }

  function show(items) {
    if (!items.some(function (item) { return item.feature || item.status !== 'done'; })) {
      note.textContent = 'No requests yet. The first one can be yours.';
      return;
    }
    note.textContent = 'Live from GitHub, most 👍 first. A new vote shows up here after a few minutes.';

    var versions = {};
    var working = [];
    var open = [];
    var problems = [];
    var shipped = [];
    items.forEach(function (item) {
      if (item.milestone && item.milestone.open) {
        (versions[item.milestone.title] = versions[item.milestone.title] || []).push(item);
      } else if (item.status === 'done') {
        // A fixed problem is only listed while its version is being built.
        if (item.feature) shipped.push(item);
      } else if (!item.feature) problems.push(item);
      else if (item.status === 'progress') working.push(item);
      else open.push(item);
    });

    Object.keys(versions)
      .sort(function (a, b) { return a.localeCompare(b, 'en', { numeric: true }); })
      .forEach(function (title) { versionGroup(title, versions[title]); });
    if (working.length) group('In progress, no version yet', '', working);
    if (open.length) group('Open for votes', 'not planned yet', open);
    if (problems.length) group('Known problems', 'reported and not fixed yet', problems);
    if (shipped.length) {
      shipped.sort(function (a, b) { return a.closedAt < b.closedAt ? 1 : -1; });
      group('Released', 'the latest first', shipped.slice(0, MAX_SHIPPED));
    }
    groups.hidden = false;
  }

  // --- loading -----------------------------------------------------------

  function load(page, collected) {
    return fetch(API + page, { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('GitHub answered ' + response.status);
        return response.json();
      })
      .then(function (answer) {
        var all = collected.concat(answer.items);
        return answer.items.length === 100 && page < MAX_PAGES ? load(page + 1, all) : all;
      });
  }

  var cached = null;
  try {
    cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
  } catch (err) {
    cached = null;
  }
  if (cached && Array.isArray(cached.items) && Date.now() - cached.at < CACHE_MS) {
    show(cached.items);
    return;
  }

  note.textContent = 'Loading the requests from GitHub …';
  load(1, [])
    .then(function (issues) {
      var loaded = toItems(issues);
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ items: loaded, at: Date.now() }));
      } catch (err) {
        // A full or blocked sessionStorage only costs a second request.
      }
      show(loaded);
    })
    .catch(function () {
      note.textContent = 'GitHub did not answer just now. The list is there, one click away.';
    });
})();
