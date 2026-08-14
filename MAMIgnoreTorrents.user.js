// ==UserScript==
// @name MAM Ignore Torrents
// @namespace    Humdinger
// @author       Humdinger
// @description  Adds thumbs up/down icons to the torrent rows to allow for managing ignored torrents
// @match        https://www.myanonamouse.net/tor/browse.php*
// @match        https://www.myanonamouse.net/tor/search.php*
// @match        https://www.myanonamouse.net/t/*
// @match        https://www.myanonamouse.net/tor/requests2.php*
// @version      0.7.4
// @icon https://cdn.myanonamouse.net/imagebucket/204586/MouseyIcon.png
// @homepage     https://www.myanonamouse.net
// @license      MIT
// @grant        GM_getValue
// @grant        GM_setValue
// @downloadURL https://github.com/TheRealHumdinger/MAM-Ignore-Torrents/raw/main/MAMIgnoreTorrents.user.js
// @updateURL https://github.com/TheRealHumdinger/MAM-Ignore-Torrents/raw/main/MAMIgnoreTorrents.user.js
// ==/UserScript==
(function () {
  "use strict";

  const DEBUG = 1; // Debugging mode on (1) or off (0)
  if (DEBUG > 0) console.log("Starting Ignored Torrents script");
  var listOfIgnoredTorrents = GM_getValue("GM_IgnoredTorrents", []);
  var listOfIgnoredRequests = GM_getValue("GM_IgnoredRequests", []);

// Check if the script is running on the requests page
  if (window.location.href.includes("/tor/requests2.php")) {
    var ignoredRequests = 0; // count of requests ignored
    var hideIgnoredRequests = GM_getValue("GM_HideIgnoredRequests", false);
    var ignoredRequestsBG = GM_getValue("GM_IgnoredRequestsBG", "#220"); // Background color for non-removed, ignored requests

    // Add the observer to the main container div with id 'ssr'
    // This one works a bit different since it looks for ol elements with class "torRow"
    // It sets a flag to allow the actions to take place only once after it's done.
    // The actions performed are reset the counts, remove the elements,
    const observableDiv = document.querySelector('ol#torRows');
    const observer = new MutationObserver((mutationsList, observer) => {
      var runIt = false;
      for (let mutation of mutationsList) {
        if (Array.from(mutation.addedNodes).some(node => node.classList && node.classList.contains('torRow'))) {
            runIt = true;
        }
      }
      if (runIt) {
          document.getElementById('ignoringRequestSpan').textContent = '';
          ignoredRequests = 0;
          addRequestRemoveButtons();
      }
    });
    observer.observe(observableDiv, { childList: true });
    // observer.disconnect();

    // Add a span to display the count of ignored requests
    let el = document.querySelector("div.blockFoot");
    var requestSpan = document.createElement("span");
    requestSpan.textContent = "";
    requestSpan.style.fontSize = "18px";
    requestSpan.id = "ignoringRequestSpan";
    el.appendChild(requestSpan);

    // Create show/hide ignored requests button
    var showHideRequestButton = document.createElement("div");
    if (hideIgnoredRequests) {
      showHideRequestButton.textContent = "Show Ignored Requests";
    } else {
      showHideRequestButton.textContent = "Remove Ignored Requests";
    }
    showHideRequestButton.id = "ignoredRequestToggle";
    showHideRequestButton.classList.add("torFormButton");
    showHideRequestButton.role = "button";
    showHideRequestButton.onclick = function () {
      if (hideIgnoredRequests) {
        hideIgnoredRequests = false;
        showHideRequestButton.textContent = "Remove Ignored Requests";
        GM_setValue("GM_HideIgnoredRequests", hideIgnoredRequests);
        window.location.reload();
      } else {
        hideIgnoredRequests = true;
        showHideRequestButton.textContent = "Show Ignored Requests";
        document.getElementById("myRequestBGColorInput").style.display = "none";
        GM_setValue("GM_HideIgnoredRequests", hideIgnoredRequests);
        removeIgnoredRequests();
      }
    };

    // Find the search reset button or similar element to insert after
    let searchResetBtn = document.getElementsByClassName("torrentSearch")[0];
    if (searchResetBtn) {
      searchResetBtn.insertAdjacentElement("afterend", showHideRequestButton);
    } else {
      // Fallback: insert at the beginning of the page content
      document.querySelector("div.blockFoot").insertAdjacentElement("beforebegin", showHideRequestButton);
    }

    // Create color picker for ignored requests background
    var requestColorInput = document.createElement("input");
    requestColorInput.classList.add("torFormButton");
    requestColorInput.type = "color";
    requestColorInput.value = ignoredRequestsBG;
    requestColorInput.id = "myRequestBGColorInput";
    if (hideIgnoredRequests) {
      requestColorInput.style.display = "none";
    }
    requestColorInput.onchange = function () {
      GM_setValue("GM_IgnoredRequestsBG", requestColorInput.value);
      for (let row of document.querySelectorAll('li.torRow')) {
        let requestLink = row.querySelector('a.torTitle[href*="/tor/viewRequest.php/"]');
        if (requestLink) {
          let requestId = requestLink.href.split("/").pop();
          if (listOfIgnoredRequests.includes(requestId)) {
            row.style.backgroundColor = requestColorInput.value;
          }
        }
      }
    };
    document.getElementById("ignoredRequestToggle").insertAdjacentElement("afterend", requestColorInput);

    // Create tooltip for color picker
    var requestColorInputDiv = document.createElement("div");
    requestColorInputDiv.id = "myRequestBGColorInputDiv";
    requestColorInputDiv.style.position = "relative";
    requestColorInputDiv.style.display = "inline-block";

    var requestColorInputTooltip = document.createElement("span");
    requestColorInputTooltip.textContent = "Set background color for ignored requests";
    requestColorInputTooltip.style = "font-size: 14px; position: absolute; width: 250px; top: 20px; margin-left: -160px; color: white; background-color: black; padding: 3px; border-radius: 6px; text-align: center; cursor: help; display: inline-block; visibility: hidden;";
    requestColorInput.onmouseover = function () {
      requestColorInputTooltip.style.visibility = "visible";
    };
    requestColorInput.onmouseout = function () {
      requestColorInputTooltip.style.visibility = "hidden";
    };
    requestColorInputDiv.appendChild(requestColorInputTooltip);
    document.getElementById("myRequestBGColorInput").insertAdjacentElement("afterend", requestColorInputDiv);

    addRequestMassActionButtons();
  }

// Check if it's on the torrent browse page or the torrent details page
  if (window.location.href.includes("/tor/browse.php")) {
    var ignored = 0; // count of torrents ignored
    var hideIgnoredTorrents = GM_getValue("GM_HideIgnoredTorrents", false);
    var ignoredBG = GM_getValue("GM_IgnoredBG", "#220"); // Background color for non-removed, ignored torrents
    // debugger

    // Add the observer to the main container div with id 'ssr'
    // This is to detect when the new torrent table is added to the page
    // The actions performed are reset the counts, remove the elements,
    // add the remove buttons, and remove the "Torrents added" rows
    const observableDiv = document.querySelector('div#ssr');
    const observer = new MutationObserver((mutationsList, observer) => {
      for (let mutation of mutationsList) {
        console.log('MUTEY!');
        if (Array.from(mutation.addedNodes).some(node => node.classList && node.classList.contains('newTorTable'))) {
          console.log('New torrent table added.');
          ignored = 0;

          document.getElementById('ignoringSpan').textContent = '';
          addRemoveButtons();
          removeTorrentAdded();
          addMassActionButtons();
        }
      }
    });
    observer.observe(observableDiv, { childList: true });
    // observer.disconnect();

    let el = document.querySelector("div.blockFoot");
    var span = document.createElement("span");
    span.textContent = "";
    span.style.fontSize = "18px";
    span.id = "ignoringSpan";
    el.appendChild(span);

    // Create show/hide ignored torrents button
    var showHideButton = document.createElement("h1");
    if (hideIgnoredTorrents) {
      showHideButton.textContent = "Show Ignored Torrents";
    } else {
      showHideButton.textContent = "Remove Ignored Torrents";
    }
    showHideButton.id = "ignoredToggle";
    showHideButton.classList.add("torFormButton");
    showHideButton.role = "button";
    showHideButton.onclick = function () {
      if (hideIgnoredTorrents) {
        hideIgnoredTorrents = false;
        showHideButton.textContent = "Remove Ignored Torrents";
        // document.getElementById("myBGColorInput").style.display = "";
        GM_setValue("GM_HideIgnoredTorrents", hideIgnoredTorrents);
        window.location.reload();
      } else {
        hideIgnoredTorrents = true;
        showHideButton.textContent = "Show Ignored Torrents";
        document.getElementById("myBGColorInput").style.display = "none";
        GM_setValue("GM_HideIgnoredTorrents", hideIgnoredTorrents);
        removeIgnoredTorrents();
      }
    };
    document.getElementById("searchReset").insertAdjacentElement("afterend", showHideButton);

    var colorInput = document.createElement("input");
    colorInput.classList.add("torFormButton");
    colorInput.type = "color";
    colorInput.value = ignoredBG;
    colorInput.id = "myBGColorInput";
    if (hideIgnoredTorrents) {
      colorInput.style.display = "none";
    }
    colorInput.onchange = function () {
      GM_setValue("GM_IgnoredBG", colorInput.value);
      for (let row of document.querySelector("table.newTorTable").querySelectorAll('[id^="tdr"]')) {
        if (listOfIgnoredTorrents.includes(row.id.substring(4))) {
          row.style.backgroundColor = colorInput.value;
        }
      }
    };
    document.getElementById("ignoredToggle").insertAdjacentElement("afterend", colorInput);

    var colorInputDiv = document.createElement("div");
    colorInputDiv.id = "myBGColorInputDiv";
    colorInputDiv.style.position = "relative";
    colorInputDiv.style.display = "inline-block";

    var colorInputTooltip = document.createElement("span");
    colorInputTooltip.textContent = "Set background color for ignored torrents";
    colorInputTooltip.style = "font-size: 14px; position: absolute; width: 250px; top: 20px; margin-left: -160px; color: white; background-color: black; padding: 3px; border-radius: 6px; text-align: center; cursor: help; display: inline-block; visibility: hidden;";
    colorInput.onmouseover = function () {
      colorInputTooltip.style.visibility = "visible";
    };
    colorInput.onmouseout = function () {
      colorInputTooltip.style.visibility = "hidden";
    };
    colorInputDiv.appendChild(colorInputTooltip);
    document.getElementById("myBGColorInput").insertAdjacentElement("afterend", colorInputDiv);
  }

// Check if it's on the torrent search page
// This works very much like the browse page: the same ignore list is shared,
// thumbs up/down icons are added to each result row, ignored torrents can be
// removed/colored, and the Show/Hide toggle + color picker live in a new
// "Ignored" item added to the left search menu (below "Advanced").
  if (window.location.href.includes("/tor/search.php")) {
    var ignoredSearch = 0; // count of torrents removed (hidden) on the search page
    var ignoredOnPage = 0; // count of ignored torrents present on the current page (shown or hidden)
    var hideIgnoredSearch = GM_getValue("GM_HideIgnoredTorrents", false);
    var searchBG = GM_getValue("GM_IgnoredBG", "#220"); // shared with the browse page
    var searchSpan; // count span, populated once the results header is found

    // The search results (table.newTorTable) live inside div#ssr and are replaced
    // when sorting or paging. Observe #ssr and reprocess whenever a new table arrives.
    const searchObservable = document.querySelector('div#ssr');
    if (searchObservable) {
      const searchObserver = new MutationObserver((mutationsList, observer) => {
        for (let mutation of mutationsList) {
          if (Array.from(mutation.addedNodes).some(node => node.classList && node.classList.contains('newTorTable'))) {
            ignoredSearch = 0;
            if (searchSpan) searchSpan.textContent = '';
            addSearchRemoveButtons();
            // A new results load may have re-rendered the tab menu / mass actions;
            // re-add ours if they went away (both calls are idempotent).
            addSearchMenuTab();
            addSearchMassActionButtons();
          }
        }
      });
      searchObserver.observe(searchObservable, { childList: true });
    }

    // Add a count span next to the results header
    searchSpan = document.createElement("span");
    searchSpan.textContent = "";
    searchSpan.style.fontSize = "18px";
    searchSpan.id = "ignoringSearchSpan";
    let searchHeader = document.querySelector('#ssr h1');
    if (searchHeader) searchHeader.appendChild(searchSpan);

    // The left search menu and the mass actions container are built/populated by
    // the site's own scripts, sometimes after this userscript runs (AJAX). Wait
    // for each to exist before injecting, rather than assuming they're present.
    // Both injectors are idempotent, so this is safe to retry.
    waitForElement('#torSearch ul[role="tablist"]', addSearchMenuTab, 20000);
    waitForElement('div#massActions', addSearchMassActionButtons, 20000);

    // Process the initial, server-rendered results table if one is already present
    if (document.querySelector("table.newTorTable")) {
      addSearchRemoveButtons();
    }
  }

  if (window.location.href.includes("/t/")) {
    var torrentId = window.location.href.split("/").pop();
    if (DEBUG > 0) console.log("Torrent ID: " + torrentId);
    // Fix suggested by pajn to get the correct div for the thumbs up/down icon
    var myDiv = document.querySelector('div.torDetRow:has(a[href^="/tor/upload.php?"]) div');

    let newImg = document.createElement("img");
    if (listOfIgnoredTorrents.includes(torrentId)) {
      newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
    } else {
      newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
    }
    newImg.onclick = function () {
      ignoreTorrent(this, torrentId);
    };
    newImg.style.cursor = "pointer";
    newImg.style.width = "18px";
    newImg.style.height = "18px";
    myDiv.insertBefore(newImg, myDiv.querySelectorAll("br")[1]);
  }

  // The function that removes the "Torrents added" rows from the table
  // these rows are really unnecessary and just take up space
  // and are better removed to make the table look cleaner
  // If you want to keep these rows, you can comment out this function and the call to it
  // in the observer callback
  function removeTorrentAdded() {
    let rows = document.querySelector("table.newTorTable").querySelectorAll('tr');
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].children[0].textContent.includes("Torrents added")) {
        rows[i].remove();
      }
    }
  }

  function addMassActionButtons() {
    let el = document.querySelector("div#massActions");
    var ignoreAllButton = document.createElement("button");
    ignoreAllButton.textContent = "Ignore All";
    //ignoreAllButton.classList.add("torFormButton");
    //ignoreAllButton.role = "button";
    ignoreAllButton.onclick = function () {
      var rows = document.querySelector("table.newTorTable").querySelectorAll('[id^="tdr"]');
      for (let i = rows.length - 1; i > -1; i--) {
        if (!listOfIgnoredTorrents.includes(rows[i].id.substring(4))) {
          ignoreTorrent(rows[i].children[3].children[2], rows[i].id.substring(4));
        }
      }
    };

    var unIgnoreAllButton = document.createElement("button");
    unIgnoreAllButton.textContent = "Unignore All";
    //unIgnoreAllButton.classList.add("torFormButton");
    //unIgnoreAllButton.role = "button";
    unIgnoreAllButton.onclick = function () {
      var rows = document.querySelector("table.newTorTable").querySelectorAll('[id^="tdr"]');
      for (let i = rows.length - 1; i > -1; i--) {
        if (listOfIgnoredTorrents.includes(rows[i].id.substring(4))) {
          ignoreTorrent(rows[i].children[3].children[2], rows[i].id.substring(4));
        }
      }
    };
    el.appendChild(document.createElement("br"));
    el.appendChild(ignoreAllButton);
    el.appendChild(document.createElement("br"));
    el.appendChild(unIgnoreAllButton);
  }
  // This is the action performed when the thumbs up/down icon is clicked on a torrent
  // If thumbs down, the torrent is added to the list of ignored torrents and the icon is changed to thumbs up
  // then the torrent is removed from the table if the hideIgnoredTorrents setting is true
  // If thumbs up, the torrent is removed from the list of ignored torrents and the icon is changed to thumbs down
  function ignoreTorrent(target, id) {
    if (target.src.includes("thumbs_down_icon")) {
      listOfIgnoredTorrents = GM_getValue("GM_IgnoredTorrents", []);
      listOfIgnoredTorrents.push(id);
      GM_setValue("GM_IgnoredTorrents", listOfIgnoredTorrents);
      target.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
      target.parentElement.parentElement.style.backgroundColor = ignoredBG;
      if (hideIgnoredTorrents) {
        ignored += 1;
        target.parentElement.parentElement.remove();
      }
    } else {
      listOfIgnoredTorrents = GM_getValue("GM_IgnoredTorrents", []);
      listOfIgnoredTorrents = listOfIgnoredTorrents.filter((item) => item !== id);
      GM_setValue("GM_IgnoredTorrents", listOfIgnoredTorrents);
      target.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
      target.parentElement.parentElement.style.backgroundColor = "";
    }
  }

  // This function adds the thumbs up/down icons to the table rows in the torrent search
  // It also removes the rows that are in the list of ignored torrents if the hideIgnoredTorrents setting is true
  // This function is called by the observer when the new torrent table is added to the page
  function addRemoveButtons() {
    let rows = document.querySelector("table.newTorTable").querySelectorAll('[id^="tdr"]');

    for (let i = 0; i < rows.length; i++) {
      if (listOfIgnoredTorrents.includes(rows[i].id.substring(4)) && hideIgnoredTorrents) {
        ignored += 1;
        rows[i].remove();
      } else {
        let tdEl = rows[i].children[3];
        let newImg = document.createElement("img");
        if (listOfIgnoredTorrents.includes(rows[i].id.substring(4))) {
          rows[i].style.backgroundColor = ignoredBG;
          newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
        } else {
          newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
        }
        newImg.onclick = function () {
          console.log(this.parentElement.parentElement.id.substring(4));
          ignoreTorrent(this, this.parentElement.parentElement.id.substring(4));
        };
        newImg.style.cursor = "pointer";
        newImg.style.width = "18px";
        newImg.style.height = "18px";
        tdEl.appendChild(newImg);
      }
    }
    if (ignored > 0) {
      span.textContent = ` ${ignored} Ignored Torrents. `;
    }
  }

  // This function removes the rows that are in the list of ignored torrents
  // The observer calls this function when the hideIgnoredTorrents setting is true
  function removeIgnoredTorrents() {
    let rows = document.querySelector("table.newTorTable").querySelectorAll('[id^="tdr"]');
    for (let i = 0; i < rows.length; i++) {
      if (listOfIgnoredTorrents.includes(rows[i].id.substring(4))) {
        ignored += 1;
        rows[i].remove();
      }
    }
    if (ignored > 0) {
      span.textContent = ` ${ignored} Ignored Torrents. `;
    }
  }

  // ========== REQUEST-SPECIFIC FUNCTIONS ==========

  // This function adds the thumbs up/down icons to request rows
  // It also removes the rows that are in the list of ignored requests if the hideIgnoredRequests setting is true
  function addRequestRemoveButtons() {
    console.log('Starting addRequestRemoveButtons');
    let rows = document.querySelectorAll('li.torRow');

    for (let i = 0; i < rows.length; i++) {
      let requestLink = rows[i].querySelector('a.torTitle[href*="/tor/viewRequest.php/"]');
      let torRight = rows[i].querySelectorAll('div.torRight')[0];
      if (requestLink) {
        let requestId = requestLink.href.split("/").pop();

        if (listOfIgnoredRequests.includes(requestId) && hideIgnoredRequests) {
          ignoredRequests += 1;
          rows[i].remove();
        } else {
          // Add thumbs up/down icon
          let newImg = document.createElement("img");
          if (listOfIgnoredRequests.includes(requestId)) {
            rows[i].style.backgroundColor = ignoredRequestsBG;
            newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
          } else {
            newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
          }
          newImg.onclick = function () {
            ignoreRequest(this, requestId, rows[i]);
          };
          newImg.style.cursor = "pointer";
          newImg.style.width = "18px";
          newImg.style.height = "18px";
          newImg.style.marginLeft = "10px";

          // Append the icon to the bottom right
          torRight.appendChild(document.createElement('br'));
          torRight.appendChild(newImg);
        }
      }
    }

    if (ignoredRequests > 0) {
      requestSpan.textContent = ` ${ignoredRequests} Ignored Requests. `;
    }
  }

  // This is the action performed when the thumbs up/down icon is clicked on a request
  // If thumbs down, the request is added to the list of ignored requests and the icon is changed to thumbs up
  // then the request is removed from the list if the hideIgnoredRequests setting is true
  // If thumbs up, the request is removed from the list of ignored requests and the icon is changed to thumbs down
  function ignoreRequest(target, id, row) {
    if (target.src.includes("thumbs_down_icon")) {
      listOfIgnoredRequests = GM_getValue("GM_IgnoredRequests", []);
      listOfIgnoredRequests.push(id);
      GM_setValue("GM_IgnoredRequests", listOfIgnoredRequests);
      target.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
      row.style.backgroundColor = ignoredRequestsBG;
      if (hideIgnoredRequests) {
        ignoredRequests += 1;
        row.remove();
        requestSpan.textContent = ` ${ignoredRequests} Ignored Requests. `;
      }
    } else {
      listOfIgnoredRequests = GM_getValue("GM_IgnoredRequests", []);
      listOfIgnoredRequests = listOfIgnoredRequests.filter((item) => item !== id);
      GM_setValue("GM_IgnoredRequests", listOfIgnoredRequests);
      target.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
      row.style.backgroundColor = "";
    }
  }

  // This function removes the rows that are in the list of ignored requests
  function removeIgnoredRequests() {
    let rows = document.querySelectorAll('li.torRow');
    for (let i = 0; i < rows.length; i++) {
      let requestLink = rows[i].querySelector('a.torTitle[href*="/tor/viewRequest.php/"]');
      if (requestLink) {
        let requestId = requestLink.href.split("/").pop();
        if (listOfIgnoredRequests.includes(requestId)) {
          ignoredRequests += 1;
          rows[i].remove();
        }
      }
    }
    if (ignoredRequests > 0) {
      requestSpan.textContent = ` ${ignoredRequests} Ignored Requests. `;
    }
  }

  // Add mass action buttons for requests (Ignore All / Unignore All)
  function addRequestMassActionButtons() {
    // Find or create a mass actions container
    let massActionsDiv = document.querySelector("div#massActions");

    // If the massActions div doesn't exist on the requests page, create one
    if (!massActionsDiv) {
      massActionsDiv = document.createElement("div");
      massActionsDiv.id = "massActions";
      massActionsDiv.style.marginTop = "10px";
      massActionsDiv.style.marginBottom = "10px";

      // Insert it before the request rows
      let requestsContainer = document.querySelector('ol.torRows');
      if (requestsContainer) {
        requestsContainer.parentElement.insertBefore(massActionsDiv, requestsContainer);
      }
    }

    var ignoreAllRequestsButton = document.createElement("button");
    ignoreAllRequestsButton.textContent = "Ignore All Requests";
    ignoreAllRequestsButton.onclick = function () {
      let rows = document.querySelectorAll('li.torRow');
      for (let i = rows.length - 1; i >= 0; i--) {
        let requestLink = rows[i].querySelector('a.torTitle[href*="/tor/viewRequest.php/"]');
        if (requestLink) {
          let requestId = requestLink.href.split("/").pop();
          if (!listOfIgnoredRequests.includes(requestId)) {
            let icon = rows[i].querySelector('img[src*="thumbs"]');
            if (icon) {
              ignoreRequest(icon, requestId, rows[i]);
            }
          }
        }
      }
    };

    var unIgnoreAllRequestsButton = document.createElement("button");
    unIgnoreAllRequestsButton.textContent = "Unignore All Requests";
    unIgnoreAllRequestsButton.onclick = function () {
      let rows = document.querySelectorAll('li.torRow');
      for (let i = rows.length - 1; i >= 0; i--) {
        let requestLink = rows[i].querySelector('a.torTitle[href*="/tor/viewRequest.php/"]');
        if (requestLink) {
          let requestId = requestLink.href.split("/").pop();
          if (listOfIgnoredRequests.includes(requestId)) {
            let icon = rows[i].querySelector('img[src*="thumbs"]');
            if (icon) {
              ignoreRequest(icon, requestId, rows[i]);
            }
          }
        }
      }
    };

    massActionsDiv.appendChild(ignoreAllRequestsButton);
    massActionsDiv.appendChild(document.createTextNode(" "));
    massActionsDiv.appendChild(unIgnoreAllRequestsButton);
    massActionsDiv.appendChild(document.createElement("br"));
  }

  // ========== SEARCH-SPECIFIC FUNCTIONS ==========

  // Waits for an element matching `selector` to exist, then calls `callback`
  // with it. Fires immediately if it already exists; otherwise watches the DOM
  // (the site builds the search menu / results via AJAX, so the elements we hook
  // into may not be present when this userscript first runs). Gives up after
  // `timeoutMs` so the observer doesn't run forever.
  function waitForElement(selector, callback, timeoutMs) {
    let existing = document.querySelector(selector);
    if (existing) {
      callback(existing);
      return;
    }
    let observer = new MutationObserver(() => {
      let el = document.querySelector(selector);
      if (el) {
        observer.disconnect();
        callback(el);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    if (timeoutMs) {
      setTimeout(() => observer.disconnect(), timeoutMs);
    }
  }

  // Adds a new "Ignored" tab to the left search menu (#torSearch), placed after
  // the "Advanced" tab, containing the Show/Hide toggle and the background color
  // picker. The search menu is a jQuery UI tabs widget, but it was initialized
  // before our tab existed, so we drive activation of our tab/panel manually.
  function addSearchMenuTab() {
    let tabsContainer = document.querySelector('#torSearch');
    let tabList = tabsContainer ? tabsContainer.querySelector('ul[role="tablist"]') : null;
    if (!tabsContainer || !tabList) {
      if (DEBUG > 0) console.log("Search menu tabs not found; skipping Ignored tab.");
      return;
    }
    // Already added (idempotent) — don't create a duplicate tab
    if (tabsContainer.querySelector('a[href="#ignoreOpts"]')) return;

    // Build the tab (li + anchor), mirroring the existing tabs' markup
    let newLi = document.createElement('li');
    newLi.setAttribute('role', 'tab');
    newLi.tabIndex = -1;
    newLi.className = 'ui-tabs-tab ui-state-default ui-tab ui-corner-left';
    newLi.setAttribute('aria-controls', 'ignoreOpts');
    newLi.setAttribute('aria-selected', 'false');
    newLi.setAttribute('aria-expanded', 'false');

    let newAnchor = document.createElement('a');
    newAnchor.href = '#ignoreOpts';
    newAnchor.className = 'ui-tabs-anchor';
    newAnchor.textContent = `Ignored (${ignoredOnPage})`;
    newAnchor.setAttribute('role', 'presentation');
    newAnchor.tabIndex = -1;
    newLi.appendChild(newAnchor);
    tabList.appendChild(newLi); // "Advanced" is the last tab, so this lands below it

    // Build the matching tab panel
    let newPanel = document.createElement('div');
    newPanel.id = 'ignoreOpts';
    newPanel.setAttribute('role', 'tabpanel');
    newPanel.className = 'ui-tabs-panel ui-corner-bottom ui-widget-content';
    newPanel.style.display = 'none';
    newPanel.setAttribute('aria-hidden', 'true');

    let heading = document.createElement('h3');
    heading.textContent = 'Ignored Torrents';
    newPanel.appendChild(heading);

    // Show/Hide ignored torrents toggle
    var showHideSearchButton = document.createElement('h1');
    showHideSearchButton.textContent = hideIgnoredSearch ? 'Show Ignored Torrents' : 'Remove Ignored Torrents';
    showHideSearchButton.id = 'ignoredSearchToggle';
    showHideSearchButton.classList.add('torFormButton');
    showHideSearchButton.role = 'button';
    showHideSearchButton.onclick = function () {
      if (hideIgnoredSearch) {
        hideIgnoredSearch = false;
        showHideSearchButton.textContent = 'Remove Ignored Torrents';
        GM_setValue('GM_HideIgnoredTorrents', hideIgnoredSearch);
        window.location.reload();
      } else {
        hideIgnoredSearch = true;
        showHideSearchButton.textContent = 'Show Ignored Torrents';
        GM_setValue('GM_HideIgnoredTorrents', hideIgnoredSearch);
        removeIgnoredSearchTorrents();
      }
    };
    newPanel.appendChild(showHideSearchButton);

    // Background color picker for ignored torrents
    var colorLabel = document.createElement('div');
    colorLabel.textContent = 'Set background color for ignored torrents';
    colorLabel.style.marginTop = '8px';
    colorLabel.style.marginBottom = '4px';
    newPanel.appendChild(colorLabel);

    var searchColorInput = document.createElement('input');
    searchColorInput.classList.add('torFormButton');
    searchColorInput.type = 'color';
    searchColorInput.value = searchBG;
    searchColorInput.id = 'mySearchBGColorInput';
    searchColorInput.onchange = function () {
      searchBG = searchColorInput.value;
      GM_setValue('GM_IgnoredBG', searchBG);
      let table = document.querySelector('table.newTorTable');
      if (table) {
        for (let row of table.querySelectorAll('tr.torrentInfo')) {
          if (row.dataset.tid && listOfIgnoredTorrents.includes(row.dataset.tid)) {
            row.style.backgroundColor = searchBG;
          }
        }
      }
    };
    newPanel.appendChild(searchColorInput);

    tabsContainer.appendChild(newPanel);

    // Show our panel and mark our tab active
    function openIgnoreTab() {
      newLi.classList.add('ui-tabs-active', 'ui-state-active');
      newLi.setAttribute('aria-selected', 'true');
      newLi.setAttribute('aria-expanded', 'true');
      newAnchor.tabIndex = 0;
      newPanel.style.display = '';
      newPanel.setAttribute('aria-hidden', 'false');
    }

    // Hide our panel and mark our tab inactive (collapsed)
    function closeIgnoreTab() {
      newLi.classList.remove('ui-tabs-active', 'ui-state-active');
      newLi.setAttribute('aria-selected', 'false');
      newLi.setAttribute('aria-expanded', 'false');
      newAnchor.tabIndex = -1;
      newPanel.style.display = 'none';
      newPanel.setAttribute('aria-hidden', 'true');
    }

    // The widget doesn't manage our tab, so drive it ourselves. It's a
    // collapsible tabs widget, so behave the same way: clicking our tab while
    // it's open collapses it; otherwise open it. Before opening, let the widget
    // collapse whatever real tab is currently active by synthetically clicking
    // it — that keeps the widget's internal state in sync so returning to that
    // tab opens it on the first click (rather than needing a second click).
    newAnchor.addEventListener('click', function (e) {
      e.preventDefault();
      if (newLi.classList.contains('ui-tabs-active')) {
        closeIgnoreTab();
        return;
      }
      let activeRealAnchor = tabList.querySelector('li.ui-tabs-tab.ui-tabs-active > a');
      if (activeRealAnchor && activeRealAnchor !== newAnchor) {
        activeRealAnchor.click(); // widget collapses its active tab/panel
      }
      openIgnoreTab();
    });

    // When one of the widget's own tabs is clicked, collapse our tab/panel so
    // it doesn't remain visible alongside the newly selected panel
    tabList.querySelectorAll('li.ui-tabs-tab > a').forEach(a => {
      if (a === newAnchor) return;
      a.addEventListener('click', function () {
        if (newLi.classList.contains('ui-tabs-active')) closeIgnoreTab();
      });
    });
  }

  // Adds the thumbs up/down icons to the search result rows (tr.torrentInfo).
  // The torrent id comes from the row's data-tid attribute and the icon goes in
  // the action cell (children[3], same column as the browse page). Ignored rows
  // are removed when hideIgnoredSearch is true.
  function addSearchRemoveButtons() {
    let table = document.querySelector('table.newTorTable');
    if (!table) return;
    let rows = table.querySelectorAll('tr.torrentInfo');

    // Recount from scratch each time this processes a (new) results table
    ignoredOnPage = 0;

    for (let i = 0; i < rows.length; i++) {
      let id = rows[i].dataset.tid;
      if (!id) continue;
      let isIgnored = listOfIgnoredTorrents.includes(id);
      if (isIgnored) ignoredOnPage += 1;
      if (isIgnored && hideIgnoredSearch) {
        ignoredSearch += 1;
        rows[i].remove();
      } else {
        let actionCell = rows[i].children[3];
        if (!actionCell) continue;
        if (actionCell.querySelector('img[src*="thumbs"]')) continue; // already added
        let newImg = document.createElement("img");
        if (isIgnored) {
          rows[i].style.backgroundColor = searchBG;
          newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
        } else {
          newImg.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
        }
        newImg.onclick = function () {
          ignoreSearchTorrent(this, this.closest('tr').dataset.tid);
        };
        newImg.style.cursor = "pointer";
        newImg.style.width = "18px";
        newImg.style.height = "18px";
        actionCell.appendChild(newImg);
      }
    }
    if (ignoredSearch > 0 && searchSpan) {
      searchSpan.textContent = ` ${ignoredSearch} Ignored Torrents. `;
    }
    updateIgnoredTabTitle();
  }

  // Updates the left-menu "Ignored" tab title to show how many ignored torrents
  // are on the current page, e.g. "Ignored (3)".
  function updateIgnoredTabTitle() {
    let anchor = document.querySelector('#torSearch a[href="#ignoreOpts"]');
    if (anchor) anchor.textContent = `Ignored (${ignoredOnPage})`;
  }

  // Toggles a search result row's ignored state (see ignoreTorrent for the
  // browse-page equivalent). Uses the shared ignore list so a torrent ignored
  // here is also ignored on the browse and detail pages.
  function ignoreSearchTorrent(target, id) {
    let row = target.closest('tr');
    if (target.src.includes("thumbs_down_icon")) {
      listOfIgnoredTorrents = GM_getValue("GM_IgnoredTorrents", []);
      listOfIgnoredTorrents.push(id);
      GM_setValue("GM_IgnoredTorrents", listOfIgnoredTorrents);
      target.src = "https://cdn.myanonamouse.net/imagebucket/204586/12008_thumbs_up_icon.png";
      if (row) row.style.backgroundColor = searchBG;
      ignoredOnPage += 1;
      if (hideIgnoredSearch && row) {
        ignoredSearch += 1;
        row.remove();
        if (searchSpan) searchSpan.textContent = ` ${ignoredSearch} Ignored Torrents. `;
      }
    } else {
      listOfIgnoredTorrents = GM_getValue("GM_IgnoredTorrents", []);
      listOfIgnoredTorrents = listOfIgnoredTorrents.filter((item) => item !== id);
      GM_setValue("GM_IgnoredTorrents", listOfIgnoredTorrents);
      target.src = "https://cdn.myanonamouse.net/imagebucket/204586/12014_thumbs_down_icon.png";
      if (row) row.style.backgroundColor = "";
      ignoredOnPage -= 1;
    }
    updateIgnoredTabTitle();
  }

  // Removes the ignored rows from the current search results table
  function removeIgnoredSearchTorrents() {
    let table = document.querySelector('table.newTorTable');
    if (!table) return;
    let rows = table.querySelectorAll('tr.torrentInfo');
    for (let i = 0; i < rows.length; i++) {
      let id = rows[i].dataset.tid;
      if (id && listOfIgnoredTorrents.includes(id)) {
        ignoredSearch += 1;
        rows[i].remove();
      }
    }
    if (ignoredSearch > 0 && searchSpan) {
      searchSpan.textContent = ` ${ignoredSearch} Ignored Torrents. `;
    }
  }

  // Adds "Ignore All" / "Unignore All" buttons to the search page mass actions
  function addSearchMassActionButtons() {
    let el = document.querySelector("div#massActions");
    if (!el) return;
    // Already added (idempotent) — don't create duplicate buttons
    if (el.querySelector("button.ignoreMassAction")) return;

    var ignoreAllButton = document.createElement("button");
    ignoreAllButton.textContent = "Ignore All";
    ignoreAllButton.classList.add("torFormButton", "ignoreMassAction");
    ignoreAllButton.onclick = function () {
      let table = document.querySelector("table.newTorTable");
      if (!table) return;
      let rows = table.querySelectorAll('tr.torrentInfo');
      for (let i = rows.length - 1; i > -1; i--) {
        let id = rows[i].dataset.tid;
        let icon = rows[i].children[3] ? rows[i].children[3].querySelector('img[src*="thumbs"]') : null;
        if (id && icon && !listOfIgnoredTorrents.includes(id)) {
          ignoreSearchTorrent(icon, id);
        }
      }
    };

    var unIgnoreAllButton = document.createElement("button");
    unIgnoreAllButton.textContent = "Unignore All";
    unIgnoreAllButton.classList.add("torFormButton", "ignoreMassAction");
    unIgnoreAllButton.onclick = function () {
      let table = document.querySelector("table.newTorTable");
      if (!table) return;
      let rows = table.querySelectorAll('tr.torrentInfo');
      for (let i = rows.length - 1; i > -1; i--) {
        let id = rows[i].dataset.tid;
        let icon = rows[i].children[3] ? rows[i].children[3].querySelector('img[src*="thumbs"]') : null;
        if (id && icon && listOfIgnoredTorrents.includes(id)) {
          ignoreSearchTorrent(icon, id);
        }
      }
    };

    el.appendChild(document.createElement("br"));
    el.appendChild(ignoreAllButton);
    el.appendChild(document.createElement("br"));
    el.appendChild(unIgnoreAllButton);
  }

  if (DEBUG > 0) console.log("Ignore Torrents script done.");
})();
