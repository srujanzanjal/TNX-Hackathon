// Popup script - handles UI for extension popup
const BACKEND_URL = "http://127.0.0.1:8000";

// Simple HTML escaper for safe rendering in popup
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML;
}

async function initPopup() {
  const contentEl = document.getElementById("content");
  const messageEl = document.getElementById("messageContainer");

  // Get current tab info
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  // Check if page is valid (not chrome://, file://, etc)
  const isInvalidPage = isPageInvalid(tab.url);
  
  if (isInvalidPage) {
    messageEl.innerHTML = `<div class="message error">Cannot load chatbot on this page</div>`;
    contentEl.innerHTML = `<div class="disabled-text">SiteSage works on regular websites. This page cannot be analyzed.</div>`;
    return;
  }

  // Check if current page is a YouTube video
  const isYouTube = tab.url.includes("youtube.com/watch") || tab.url.includes("youtu.be/");
  
  if (isYouTube) {
    renderYouTubeIngestUI(contentEl, messageEl, tab.url);
    return;
  }

  // Check if current page looks like a PDF
  const isPDF = tab.url.toLowerCase().includes('.pdf');
  if (isPDF) {
    renderPDFIngestUI(contentEl, messageEl, tab.url);
    return;
  }

  // Extract domain for site_id
  const siteId = extractDomain(tab.url);
  
  // Check if site is already ingested (cached)
  chrome.storage.local.get(`site_${siteId}`, (result) => {
    const cached = result[`site_${siteId}`];
    
    if (cached) {
      renderChatUI(contentEl, messageEl, siteId, cached, tab.url);
    } else {
      renderIngestUI(contentEl, messageEl, siteId, tab.url);
    }
  });
}

function isPageInvalid(url) {
  const invalidProtocols = ["chrome://", "file://", "about://", "data://", "edge://"];
  return invalidProtocols.some(proto => url.startsWith(proto));
}

function extractDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.replace(/^www\./, "");
  } catch {
    return "unknown";
  }
}

function renderIngestUI(contentEl, messageEl, siteId, url) {
  contentEl.innerHTML = `
    <div class="status-section">
      <div class="status-label">Current Website</div>
      <div class="status-value">${siteId}</div>
    </div>
    <button class="btn-primary" id="ingestBtn">Initialize Chatbot for This Site</button>
  `;

  document.getElementById("ingestBtn").addEventListener("click", () => {
    ingestSite(siteId, url, contentEl, messageEl);
  });
}

function renderChatUI(contentEl, messageEl, siteId, cached, url) {
  const tpl = document.getElementById("chatTemplate");
  contentEl.innerHTML = "";
  contentEl.appendChild(tpl.content.cloneNode(true));

  const status = document.getElementById("chatStatus");
  status.innerHTML = `
    <div class="status-label">✓ Ready to Chat</div>
    <div class="status-value">${siteId}</div>
    <div style="font-size: 11px; color: #666; margin-top: 4px;">${(cached.chunksIndexed || cached.chunks_indexed || 0)} chunks indexed</div>
  `;

  const modeToggle = document.getElementById("modeToggle");
  const modeLabel = document.getElementById("modeLabel");
  const messagesEl = document.getElementById("messages");
  const inputEl = document.getElementById("chatInput");
  const sendBtn = document.getElementById("sendBtn");
  const sourcesEl = document.getElementById("sources");
  const sourcesListEl = document.getElementById("sourcesList");

  let ragMode = true;
  modeToggle.addEventListener("click", (e) => {
    ragMode = !ragMode;
    e.target.classList.toggle("active");
    modeLabel.textContent = ragMode ? "✓ Verified Answers" : "🧠 Explained Answers";
  });

  function addMessage(role, content, mode = null) {
    const wrap = document.createElement("div");
    wrap.style.marginBottom = "8px";
    const bubble = document.createElement("div");
    bubble.style.borderRadius = "8px";
    bubble.style.padding = "8px 12px";
    bubble.style.maxWidth = "85%";
    bubble.style.wordBreak = "break-word";
    if (role === "user") {
      bubble.style.background = "#4f46e5";
      bubble.style.color = "white";
      bubble.style.marginLeft = "auto";
    } else {
      bubble.style.background = "white";
      bubble.style.color = "#333";
      bubble.style.border = "1px solid #e5e7eb";
    }
    if (role === "assistant" && mode) {
      const badge = document.createElement("span");
      badge.style.fontSize = "11px";
      badge.style.fontWeight = "600";
      badge.style.padding = "2px 6px";
      badge.style.borderRadius = "4px";
      badge.style.display = "inline-block";
      badge.style.marginBottom = "4px";
      if (mode === "rag") {
        badge.textContent = "Source-only";
        badge.style.background = "#dbeafe";
        badge.style.color = "#0c4a6e";
      } else {
        badge.textContent = "Source + Reasoning";
        badge.style.background = "#e9d5ff";
        badge.style.color = "#6b21a8";
      }
      wrap.appendChild(badge);
    }
    bubble.innerHTML = `<p>${escapeHtml(content)}</p>`;
    wrap.appendChild(bubble);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function sendChat() {
    const text = inputEl.value.trim();
    if (!text) return;
    if (!siteId) {
      messageEl.innerHTML = `<div class="message error">Please ingest content first.</div>`;
      return;
    }
    addMessage("user", text);
    inputEl.value = "";

    const payload = {
      question: text,
      site_id: siteId,
      mode: ragMode ? "rag" : "general",
    };

    const resp = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { action: "chat", backendUrl: BACKEND_URL, payload },
        (r) => resolve(r)
      );
    });

    if (!resp || !resp.ok) {
      const errMsg = (resp && resp.error) || "Failed to fetch";
      addMessage("assistant", `Sorry, I encountered an error: ${errMsg}`);
      return;
    }

    const data = resp.data;
    addMessage("assistant", data.answer || data.message, data.mode || (ragMode ? "rag" : "general"));

    if (data.sources && data.sources.length > 0) {
      sourcesListEl.innerHTML = data.sources
        .map((src) => {
          // Handle both string sources (old format) and object sources (new format)
          const url = typeof src === "string" ? src : src.url;
          const displayText = src.title || url;
          
          return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="display:block; font-size:12px; color:#4f46e5; text-decoration:none; margin-bottom:6px;">${escapeHtml(displayText)}</a>`;
        })
        .join("");
      sourcesEl.style.display = "block";
    } else {
      sourcesEl.style.display = "none";
      sourcesListEl.innerHTML = "";
    }

  }

  sendBtn.addEventListener("click", sendChat);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendChat();
  });

  // Add re-ingest button below status
  const re = document.createElement("button");
  re.className = "btn-secondary";
  re.textContent = "Re-ingest";
  re.style.marginTop = "8px";
  status.appendChild(re);
  re.addEventListener("click", () => {
    chrome.storage.local.remove(`site_${siteId}`);
    renderIngestUI(contentEl, messageEl, siteId, url);
  });

}

async function ingestSite(siteId, url, contentEl, messageEl) {
  const btn = document.getElementById("ingestBtn");
  btn.disabled = true;
  btn.textContent = "Initializing...";
  
  messageEl.innerHTML = `<div class="message info">Fetching and embedding website content...</div>`;

  try {
    const resp = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { action: "ingest", backendUrl: BACKEND_URL, url },
        (r) => resolve(r)
      );
    });

    if (!resp || !resp.ok) {
      throw new Error(resp && resp.error ? resp.error : "Backend error");
    }

    const data = resp.data;
    
    // Cache the ingestion result
    chrome.storage.local.set({
      [`site_${siteId}`]: {
        url,
        chunksIndexed: data.chunks_indexed || 0,
        pagesIndexed: data.pages_crawled || 0,
        cached: data.cached || false,
        timestamp: Date.now(),
      },
    });

    messageEl.innerHTML = `<div class="message success">✓ Ready! Start chatting below</div>`;
    renderChatUI(contentEl, messageEl, siteId, data, url);
  } catch (error) {
    messageEl.innerHTML = `<div class="message error">Error: ${error.message}</div>`;
    btn.disabled = false;
    btn.textContent = "Initialize Chatbot for This Site";
  }
}

  async function ingestYouTubeVideo(videoUrl, siteIdOverride, contentEl, messageEl) {
    const btn = document.getElementById("ingestYouTubeBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Indexing...";
    }

    messageEl.innerHTML = `<div class="message info">Fetching transcript and embedding...</div>`;

    try {
      const resp = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { action: "ingestYoutube", backendUrl: BACKEND_URL, videoUrl, siteId: siteIdOverride },
          (r) => resolve(r)
        );
      });

      if (!resp || !resp.ok) {
        throw new Error(resp && resp.error ? resp.error : "Backend error");
      }

      const data = resp.data;
      const siteId = data.site_id || siteIdOverride || `youtube-${(data.video_id || "video")}`;

      chrome.storage.local.set({
        [`site_${siteId}`]: {
          url: videoUrl,
          chunksIndexed: data.chunks_indexed || 0,
          pagesIndexed: data.segments_processed || 0,
          cached: false,
          timestamp: Date.now(),
        },
      });

      messageEl.innerHTML = `<div class="message success">✓ Video indexed. Ready to chat.</div>`;
      renderChatUI(contentEl, messageEl, siteId, data, videoUrl);
    } catch (error) {
      console.error("YouTube ingest error", error);
      messageEl.innerHTML = `<div class="message error">Error: ${error.message}</div>`;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Index This Video";
      }
    }

    async function ingestPdfUrl(pdfUrl, siteIdOverride, contentEl, messageEl) {
      const btn = document.getElementById("ingestPdfBtn");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Indexing...";
      }

      messageEl.innerHTML = `<div class="message info">Fetching PDF and embedding...</div>`;

      try {
        const resp = await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            { action: "ingestPdf", backendUrl: BACKEND_URL, pdfUrl, siteId: siteIdOverride },
            (r) => resolve(r)
          );
        });

        if (!resp || !resp.ok) {
          throw new Error(resp && resp.error ? resp.error : "Backend error");
        }

        const data = resp.data;
        const siteId = data.site_id || siteIdOverride || `pdf-${(data.source_url || "file")}`;

        chrome.storage.local.set({
          [`site_${siteId}`]: {
            url: pdfUrl,
            chunksIndexed: data.chunks_indexed || 0,
            pagesIndexed: data.pages_processed || 0,
            cached: false,
            timestamp: Date.now(),
          },
        });

        messageEl.innerHTML = `<div class="message success">✓ PDF indexed. Ready to chat.</div>`;
        renderChatUI(contentEl, messageEl, siteId, data, pdfUrl);
      } catch (error) {
        console.error("PDF ingest error", error);
        messageEl.innerHTML = `<div class="message error">Error: ${error.message}</div>`;
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Index This PDF";
        }
      }
    }
  }

function renderYouTubeIngestUI(contentEl, messageEl, videoUrl) {
  const videoId = videoUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/)?.[1] || "unknown";
  
  contentEl.innerHTML = `
    <div class="status-section">
      <div class="status-label">🎥 YouTube Video Detected</div>
      <div class="status-value" style="font-size: 11px;">Video ID: ${escapeHtml(videoId)}</div>
    </div>
    <div style="font-size: 11px; color: #666; margin: 12px 0; line-height: 1.4;">
      You can index this video directly. Optionally provide a site_id to group with an existing site.
    </div>
    <label style="display:block; font-size: 12px; margin-bottom:4px; color:#444;">Optional site_id</label>
    <input id="customSiteId" placeholder="leave blank for auto (youtube-${escapeHtml(videoId)})" style="width:100%; padding:8px; border:1px solid #e5e7eb; border-radius:6px; margin-bottom:8px;" />
    <button class="btn-primary" id="ingestYouTubeBtn" style="width: 100%;">Index This Video</button>
    <button class="btn-secondary" id="copyYouTubeUrl" style="width: 100%; margin-top: 8px;">Copy Video URL</button>
  `;

  const ingestBtn = document.getElementById("ingestYouTubeBtn");
  ingestBtn.addEventListener("click", async () => {
    const siteIdOverride = document.getElementById("customSiteId").value.trim() || null;
    ingestYouTubeVideo(videoUrl, siteIdOverride, contentEl, messageEl);
  });

  document.getElementById("copyYouTubeUrl").addEventListener("click", () => {
    navigator.clipboard.writeText(videoUrl);
    messageEl.innerHTML = `<div class="message success">✓ URL copied to clipboard</div>`;
    setTimeout(() => {
      messageEl.innerHTML = "";
    }, 2000);
  });
}

function renderPDFIngestUI(contentEl, messageEl, pdfUrl) {
  const pdfName = pdfUrl.split('/').pop() || "pdf";

  contentEl.innerHTML = `
    <div class="status-section">
      <div class="status-label">📄 PDF Detected</div>
      <div class="status-value" style="font-size: 11px;">${escapeHtml(pdfName)}</div>
    </div>
    <div style="font-size: 11px; color: #666; margin: 12px 0; line-height: 1.4;">
      You can index this PDF directly. Optionally provide a site_id to group with other sources.
    </div>
    <label style="display:block; font-size: 12px; margin-bottom:4px; color:#444;">Optional site_id</label>
    <input id="customPdfSiteId" placeholder="leave blank for auto (pdf-${escapeHtml(pdfName)})" style="width:100%; padding:8px; border:1px solid #e5e7eb; border-radius:6px; margin-bottom:8px;" />
    <button class="btn-primary" id="ingestPdfBtn" style="width: 100%;">Index This PDF</button>
  `;

  const ingestBtn = document.getElementById("ingestPdfBtn");
  ingestBtn.addEventListener("click", async () => {
    const siteIdOverride = document.getElementById("customPdfSiteId").value.trim() || null;
    ingestPdfUrl(pdfUrl, siteIdOverride, contentEl, messageEl);
  });
}

// Sidebar removed; chatbot runs directly in popup

// Initialize when popup opens
document.addEventListener("DOMContentLoaded", initPopup);
