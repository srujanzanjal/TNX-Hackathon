// Background service worker (Manifest V3)
// Used for handling long-running tasks and message passing

chrome.runtime.onInstalled.addListener(() => {
  console.log("SiteSage extension installed");
});

// Message bridge: proxy network calls to backend to avoid PNA/CORS issues
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const { action } = request || {};

  if (action === "chat") {
    const { backendUrl, payload } = request;
    console.log("[SiteSage] chat request", { backendUrl, payload });

    const doFetch = (url) =>
      fetch(`${url}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

    doFetch(backendUrl)
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Backend ${res.status}: ${text}`);
        }
        return res.json();
      })
      .then((data) => {
        console.log("[SiteSage] chat response", data);
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        console.warn("[SiteSage] chat error", err);
        const fallbackUrl = backendUrl.includes("127.0.0.1")
          ? backendUrl.replace("127.0.0.1", "localhost")
          : backendUrl.includes("localhost")
          ? backendUrl.replace("localhost", "127.0.0.1")
          : null;
        if (fallbackUrl) {
          doFetch(fallbackUrl)
            .then(async (res) => {
              if (!res.ok) {
                const text = await res.text();
                throw new Error(`Backend ${res.status}: ${text}`);
              }
              return res.json();
            })
            .then((data) => sendResponse({ ok: true, data }))
            .catch((err2) => sendResponse({ ok: false, error: err2.message }));
          return true;
        }
        sendResponse({ ok: false, error: err.message });
      });
    return true; // async response
  }

  if (action === "ingest") {
    const { backendUrl, url } = request;
    console.log("[SiteSage] ingest request", { backendUrl, url });

    const doFetch = (u) =>
      fetch(`${u}/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
      });

    doFetch(backendUrl)
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Backend ${res.status}: ${text}`);
        }
        return res.json();
      })
      .then((data) => {
        console.log("[SiteSage] ingest response", data);
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        console.warn("[SiteSage] ingest error", err);
        const fallbackUrl = backendUrl.includes("127.0.0.1")
          ? backendUrl.replace("127.0.0.1", "localhost")
          : backendUrl.includes("localhost")
          ? backendUrl.replace("localhost", "127.0.0.1")
          : null;
        if (fallbackUrl) {
          doFetch(fallbackUrl)
            .then(async (res) => {
              if (!res.ok) {
                const text = await res.text();
                throw new Error(`Backend ${res.status}: ${text}`);
              }
              return res.json();
            })
            .then((data) => sendResponse({ ok: true, data }))
            .catch((err2) => sendResponse({ ok: false, error: err2.message }));
          return true;
        }
        sendResponse({ ok: false, error: err.message });
      });
    return true; // async response
  }

  if (action === "ingestYoutube") {
    const { backendUrl, videoUrl, siteId } = request;
    console.log("[SiteSage] ingest youtube request", { backendUrl, videoUrl, siteId });

    const doFetch = (u) =>
      fetch(`${u}/ingest/youtube`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_url: videoUrl, site_id: siteId || null }),
      });

    doFetch(backendUrl)
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Backend ${res.status}: ${text}`);
        }
        return res.json();
      })
      .then((data) => {
        console.log("[SiteSage] ingest youtube response", data);
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        console.warn("[SiteSage] ingest youtube error", err);
        const fallbackUrl = backendUrl.includes("127.0.0.1")
          ? backendUrl.replace("127.0.0.1", "localhost")
          : backendUrl.includes("localhost")
          ? backendUrl.replace("localhost", "127.0.0.1")
          : null;
        if (fallbackUrl) {
          doFetch(fallbackUrl)
            .then(async (res) => {
              if (!res.ok) {
                const text = await res.text();
                throw new Error(`Backend ${res.status}: ${text}`);
              }
              return res.json();
            })
            .then((data) => sendResponse({ ok: true, data }))
            .catch((err2) => sendResponse({ ok: false, error: err2.message }));
          return true;
        }
        sendResponse({ ok: false, error: err.message });
      });
    return true; // async response
  }

  if (action === "ingestPdf") {
    const { backendUrl, pdfUrl, siteId } = request;
    console.log("[SiteSage] ingest pdf request", { backendUrl, pdfUrl, siteId });

    const doFetch = (u) =>
      fetch(`${u}/ingest/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: pdfUrl, site_id: siteId || null }),
      });

    doFetch(backendUrl)
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Backend ${res.status}: ${text}`);
        }
        return res.json();
      })
      .then((data) => {
        console.log("[SiteSage] ingest pdf response", data);
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        console.warn("[SiteSage] ingest pdf error", err);
        const fallbackUrl = backendUrl.includes("127.0.0.1")
          ? backendUrl.replace("127.0.0.1", "localhost")
          : backendUrl.includes("localhost")
          ? backendUrl.replace("localhost", "127.0.0.1")
          : null;
        if (fallbackUrl) {
          doFetch(fallbackUrl)
            .then(async (res) => {
              if (!res.ok) {
                const text = await res.text();
                throw new Error(`Backend ${res.status}: ${text}`);
              }
              return res.json();
            })
            .then((data) => sendResponse({ ok: true, data }))
            .catch((err2) => sendResponse({ ok: false, error: err2.message }));
          return true;
        }
        sendResponse({ ok: false, error: err.message });
      });
    return true; // async response
  }

  // PDF ingestion removed
});


// chrome.action.onClicked.addListener(async (tab) => {
//   if (!tab?.id) return;

//   await chrome.sidePanel.open({ tabId: tab.id });
//   await chrome.sidePanel.setOptions({
//     tabId: tab.id,
//     path: "popup.html",
//     enabled: true
//   });
// });



chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;

  await chrome.sidePanel.open({ tabId: tab.id });
  await chrome.sidePanel.setOptions({
    tabId: tab.id,
    path: "popup.html",
    enabled: true
  });
});