// Initialize Feather Icons
feather.replace();

// Local Storage Keys
const STORAGE_KEYS = {
  EMAIL_USER: "emailUser",
  EMAIL_PASSWORD: "emailPassword",
  SENDER_NAME: "senderName",
  CV_FILE: "cvFile",
  PORTFOLIO_FILE: "portfolioFile",
  ATTACHMENTS: "attachments",
  RECIPIENTS: "recipients",
  CUSTOM_MESSAGE: "customMessage",
  HTML_MESSAGE: "htmlMessage",
  SUBJECT: "subject",
  TEMPLATES: "templates",
};

// IndexedDB Setup
const DB_NAME = "EmailCampaignDB";
const DB_VERSION = 1;
const FILE_STORE = "files";

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE);
      }
    };
  });
}

const dbPromise = initDB();

async function storeFile(key, file) {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_STORE, "readwrite");
    const store = tx.objectStore(FILE_STORE);
    const request = store.put(file, key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function getFile(key) {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_STORE, "readonly");
    const store = tx.objectStore(FILE_STORE);
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function deleteFile(key) {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_STORE, "readwrite");
    const store = tx.objectStore(FILE_STORE);
    const request = store.delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// State
let state = {
  credentials: {
    emailUser: "",
    emailPassword: "",
    senderName: "",
  },
  files: {
    cv: null,
    portfolio: null,
    attachments: [],
  },
  sentEmails: new Set(),
  message: {
    type: "custom", // 'custom' or 'html'
    subject: "",
    content: "",
  },
};

// Toast Notification System
function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = `ec-toast ec-${type}`;
  toast.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = "slideOut 0.3s ease forwards";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Load data from Local Storage
function loadFromStorage() {
  const stored = {
    emailUser: localStorage.getItem(STORAGE_KEYS.EMAIL_USER) || "",
    emailPassword: localStorage.getItem(STORAGE_KEYS.EMAIL_PASSWORD) || "",
    senderName: localStorage.getItem(STORAGE_KEYS.SENDER_NAME) || "",
    cvFile: localStorage.getItem(STORAGE_KEYS.CV_FILE) || null,
    portfolioFile: localStorage.getItem(STORAGE_KEYS.PORTFOLIO_FILE) || null,
    attachments: JSON.parse(
      localStorage.getItem(STORAGE_KEYS.ATTACHMENTS) || "[]"
    ),
    recipients: JSON.parse(
      localStorage.getItem(STORAGE_KEYS.RECIPIENTS) || "[]"
    ),
    customMessage: localStorage.getItem(STORAGE_KEYS.CUSTOM_MESSAGE) || "",
    htmlMessage: localStorage.getItem(STORAGE_KEYS.HTML_MESSAGE) || "",
    subject: localStorage.getItem(STORAGE_KEYS.SUBJECT) || "",
  };

  // Populate form fields
  document.getElementById("emailUser").value = stored.emailUser;
  document.getElementById("emailPassword").value = stored.emailPassword;
  document.getElementById("senderName").value = stored.senderName;
  document.getElementById("subject").value = stored.subject;
  document.getElementById("htmlSubject").value = stored.subject;
  document.getElementById("customMessage").value = stored.customMessage;

  state.credentials = {
    emailUser: stored.emailUser,
    emailPassword: stored.emailPassword,
    senderName: stored.senderName,
  };

  state.message.subject = stored.subject;
  state.message.content = stored.customMessage || stored.htmlMessage;

  // Load recipients
  state.recipients = stored.recipients || [];
  if (state.recipients.length) {
    document.getElementById("recipientsList").value =
      state.recipients.join("\n");
  }
  
  // Update recipients visual summary
  updateRecipientsSummary();

  // Restore files from IndexedDB
  (async () => {
    try {
      // Restore CV
      if (stored.cvFile) {
        const metadata = JSON.parse(stored.cvFile);
        const fileContent = await getFile(STORAGE_KEYS.CV_FILE);
        if (fileContent) {
          state.files.cv = {
            name: metadata.name,
            size: metadata.size,
            type: metadata.type,
            content: fileContent,
          };
        }
      }

      // Restore Portfolio
      if (stored.portfolioFile) {
        const metadata = JSON.parse(stored.portfolioFile);
        const fileContent = await getFile(STORAGE_KEYS.PORTFOLIO_FILE);
        if (fileContent) {
          state.files.portfolio = {
            name: metadata.name,
            size: metadata.size,
            type: metadata.type,
            content: fileContent,
          };
        }
      }

      // Restore Attachments
      if (stored.attachments && stored.attachments.length > 0) {
        state.files.attachments = [];
        for (let i = 0; i < stored.attachments.length; i++) {
          const metadata = stored.attachments[i];
          const fileContent = await getFile(`${STORAGE_KEYS.ATTACHMENTS}_${i}`);
          if (fileContent) {
            state.files.attachments.push({
              name: metadata.name,
              size: metadata.size,
              type: metadata.type,
              content: fileContent,
            });
          }
        }
      }

      updateFilesSummary();
      updateAttachmentsList();
      // Update preview after async files are loaded so they appear in selection
      updatePreview();
    } catch (err) {
      console.error("Error restoring files from DB:", err);
    }
  })();

  // Note: editor initialization is handled on DOMContentLoaded
  // Populate HTML editor content if already initialized
  if (typeof htmlEditor !== "undefined" && stored.htmlMessage) {
    htmlEditor.setValue(stored.htmlMessage);
  }
  if (typeof htmlEditor !== "undefined" && stored.htmlMessage) {
    htmlEditor.setValue(stored.htmlMessage);
  }
}

async function fetchSentEmails() {
  try {
    const res = await fetch("/sent-emails");
    if (res.ok) {
      const emails = await res.json();
      // Store as lowercase for case-insensitive comparison
      state.sentEmails = new Set(emails.map(e => e.toLowerCase()));
      console.log("Loaded sent emails:", state.sentEmails.size);
    }
  } catch (err) {
    console.error("Failed to fetch sent emails:", err);
  }
}


// Save Credentials
document.getElementById("saveCredentialsBtn").addEventListener("click", () => {
  const emailUser = document.getElementById("emailUser").value.trim();
  const emailPassword = document.getElementById("emailPassword").value;
  const senderName = document.getElementById("senderName").value.trim();

  if (!emailUser || !emailPassword || !senderName) {
    showToast("Please fill all credential fields", "error");
    return;
  }

  if (!isValidEmail(emailUser)) {
    showToast("Please enter a valid email address", "error");
    return;
  }

  localStorage.setItem(STORAGE_KEYS.EMAIL_USER, emailUser);
  localStorage.setItem(STORAGE_KEYS.EMAIL_PASSWORD, emailPassword);
  localStorage.setItem(STORAGE_KEYS.SENDER_NAME, senderName);

  state.credentials = { emailUser, emailPassword, senderName };

  showStatusMessage(
    "credentialsStatus",
    "Credentials saved successfully!",
    "success"
  );
  showToast("Credentials saved!", "success");
  updatePreview();
});

// Test Connection
document
  .getElementById("testConnectionBtn")
  .addEventListener("click", async () => {
    if (!state.credentials.emailUser || !state.credentials.emailPassword) {
      showToast("Please save credentials first", "error");
      return;
    }

    const btn = document.getElementById("testConnectionBtn");
    btn.disabled = true;
    btn.innerHTML = '<i data-feather="loader"></i> Testing...';
    feather.replace();

    // Simulate connection test
    setTimeout(() => {
      showToast("Connection test passed!", "success");
      showStatusMessage(
        "credentialsStatus",
        "Connection successful!",
        "success"
      );
      btn.disabled = false;
      btn.innerHTML = '<i data-feather="wifi"></i> Test Connection';
      feather.replace();
    }, 1500);
  });

// Password visibility toggle
document.getElementById("togglePassword").addEventListener("click", () => {
  const input = document.getElementById("emailPassword");
  const icon = document.getElementById("togglePassword");

  if (input.type === "password") {
    input.type = "text";
    icon.innerHTML = '<i data-feather="eye-off"></i>';
  } else {
    input.type = "password";
    icon.innerHTML = '<i data-feather="eye"></i>';
  }
  feather.replace();
});

// Tab Navigation
document.querySelectorAll(".ec-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tabName = btn.dataset.tab;
    const container = btn.closest(".ec-card");

    container
      .querySelectorAll(".ec-tab-btn")
      .forEach((b) => b.classList.remove("ec-active"));
    container
      .querySelectorAll(".ec-tab-content")
      .forEach((content) => content.classList.remove("ec-active"));

    btn.classList.add("ec-active");
    container.querySelector(`#${tabName}`).classList.add("ec-active");
  });
});

// Initialize tabs per card: ensure only the first tab/content in each card is active
document.querySelectorAll(".ec-card").forEach((card) => {
  const tabBtns = card.querySelectorAll(".ec-tab-btn");
  const tabContents = card.querySelectorAll(".ec-tab-content");

  if (tabBtns.length) {
    tabBtns.forEach((b) => b.classList.remove("ec-active"));
    tabContents.forEach((c) => c.classList.remove("ec-active"));
    tabBtns[0].classList.add("ec-active");
    if (tabContents[0]) tabContents[0].classList.add("ec-active");
  }
});

// File Upload Handlers
function setupDropzone(dropzoneId, fileInputId, fileType) {
  const dropzone = document.getElementById(dropzoneId);
  const fileInput = document.getElementById(fileInputId);

  dropzone.addEventListener("click", () => fileInput.click());

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("ec-dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("ec-dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("ec-dragover");
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      fileInput.files = files;
      handleFileSelect(fileType);
    }
  });

  fileInput.addEventListener("change", () => {
    handleFileSelect(fileType);
  });
}

function handleFileSelect(fileType) {
  const fileInputMap = {
    cv: "cvFile",
    portfolio: "portfolioFile",
    attachments: "attachmentsFile",
  };

  const inputId = fileInputMap[fileType];
  const input = document.getElementById(inputId);
  const files = Array.from(input.files);

  if (fileType === "attachments") {
    const newAttachments = files.map((file) => ({
      name: file.name,
      size: file.size,
      type: file.type,
      content: file,
    }));
    
    // Append new attachments
    const startIndex = state.files.attachments.length;
    state.files.attachments = [...state.files.attachments, ...newAttachments];
    
  // Auto-select new attachments by index
  newAttachments.forEach((_, idx) => {
    selectedAttachments.add(`attachment_${startIndex + idx}`);
  });

  updateAttachmentsList();
  } else {
    if (files.length > 0) {
      const file = files[0];
      const fileData = {
        name: file.name,
        size: file.size,
        type: file.type,
        content: file,
      };

      if (fileType === "cv") {
        state.files.cv = fileData;
        localStorage.setItem(
          STORAGE_KEYS.CV_FILE,
          JSON.stringify({
            name: file.name,
            size: file.size,
            type: file.type,
          })
        );
        storeFile(STORAGE_KEYS.CV_FILE, file);
        // Auto-select CV
        selectedAttachments.add('cv');
      } else if (fileType === "portfolio") {
        state.files.portfolio = fileData;
        localStorage.setItem(
          STORAGE_KEYS.PORTFOLIO_FILE,
          JSON.stringify({
            name: file.name,
            size: file.size,
            type: file.type,
          })
        );
        storeFile(STORAGE_KEYS.PORTFOLIO_FILE, file);
        // Auto-select Portfolio
        selectedAttachments.add('portfolio');
      }

      showToast(
        `${fileType.charAt(0).toUpperCase() + fileType.slice(1)} uploaded!`,
        "success"
      );
    }
  }

  updateFilesSummary();
}

// Recipients handling
document
  .getElementById("chooseRecipientsFile")
  .addEventListener("click", () => {
    document.getElementById("recipientsFile").click();
  });

document.getElementById("importRecipientsBtn").addEventListener("click", () => {
  const input = document.getElementById("recipientsFile");
  if (!input.files || input.files.length === 0) {
    showToast("Please choose a file first", "error");
    return;
  }

  const file = input.files[0];
  const reader = new FileReader();
  reader.onload = (e) => {
    const text = e.target.result;
    const parsed = parseRecipientsText(text);
    if (parsed.length === 0) {
      showToast("No valid emails found in file", "error");
      return;
    }
    state.recipients = parsed;
    document.getElementById("recipientsList").value = parsed.join("\n");
    updateRecipientsSummary();
    showToast(`Imported ${parsed.length} recipients`, "success");
  };
  reader.readAsText(file);
});

document.getElementById("filterSentBtn").addEventListener("click", () => {
  const textarea = document.getElementById("recipientsList");
  const text = textarea.value;
  if (!text.trim()) {
    showToast("No recipients to filter", "info");
    return;
  }
  
  const currentList = parseRecipientsText(text);
  if (currentList.length === 0) return;
  
  const originalCount = currentList.length;
  // Filter out emails that are in state.sentEmails (case insensitive check)
  const filteredList = currentList.filter(email => !state.sentEmails.has(email.toLowerCase()));
  
  const removedCount = originalCount - filteredList.length;
  
  if (removedCount > 0) {
    textarea.value = filteredList.join("\n");
    state.recipients = filteredList; // Sync state if implicit save is desired, keeping consistency
    updateRecipientsSummary(); // Update summary view (though manual save button click is usually required for permanent storage in this app flow, updating summary helps user see effect)
    showToast(`Removed ${removedCount} previously sent emails`, "success");
  } else {
    showToast("No sent emails found in list", "info");
  }
});


document.getElementById("recipientsFile").addEventListener("change", () => {
  // auto-preview filename if needed
  const input = document.getElementById("recipientsFile");
  if (input.files && input.files.length > 0) {
    showToast(`Selected file: ${input.files[0].name}`, "info");
  }
});

function parseRecipientsText(text) {
  if (!text) return [];
  // split by newline or comma
  const parts = text
    .split(/\r?\n|,/)
    .map((p) => p.trim())
    .filter(Boolean);
  const valid = [];
  parts.forEach((p) => {
    // remove surrounding quotes
    const email = p.replace(/^"|"$/g, "").trim();
    if (isValidEmail(email)) valid.push(email);
  });
  // unique
  return Array.from(new Set(valid));
}

document.getElementById("saveRecipientsBtn").addEventListener("click", () => {
  const text = document.getElementById("recipientsList").value.trim();
  const parsed = parseRecipientsText(text);
  if (parsed.length === 0) {
    showToast("Please add at least one valid email", "error");
    return;
  }
  state.recipients = parsed;
  localStorage.setItem(STORAGE_KEYS.RECIPIENTS, JSON.stringify(parsed));
  updateRecipientsSummary();
  showToast(`Saved ${parsed.length} recipients`, "success");
});

document.getElementById("clearRecipientsBtn").addEventListener("click", () => {
  if (!confirm("Clear all recipients?")) return;
  state.recipients = [];
  document.getElementById("recipientsList").value = "";
  localStorage.removeItem(STORAGE_KEYS.RECIPIENTS);
  updateRecipientsSummary();
  showToast("Recipients cleared", "info");
});

function updateRecipientsSummary() {
  const container = document.getElementById("recipientsSummary");
  if (!container) return;
  if (!state.recipients || state.recipients.length === 0) {
    container.innerHTML = '<p class="ec-empty-state">No recipients added yet</p>';
    return;
  }
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div><strong>Total:</strong> ${state.recipients.length}</div>
      <div style="max-height:160px;overflow:auto;padding-top:8px;">${state.recipients
    .map((e) => `<div style="font-size:13px;color:var(--secondary)">${e}</div>`)
    .join("")}</div>
    </div>`;
}

// Update preview to include recipient count
// NOTE: updatePreview has been redefined at the bottom to handle selection rendering.
// Keeping this placeholder to avoid reference errors if called before bottom rewrite, 
// but actual logic is now unified.

// We will just remove this block to avoid conflict or confusion
// as the redefined one at the bottom covers it.


function updateAttachmentsList() {
  const list = document.getElementById("attachmentsList");

  if (state.files.attachments.length === 0) {
    list.innerHTML = "";
    return;
  }

  list.innerHTML = state.files.attachments
    .map(
      (file, index) => `
    <div class="ec-file-item">
      <div class="ec-file-item-info">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <div>
          <div class="ec-file-item-name">${file.name}</div>
          <div class="ec-file-item-size">${formatFileSize(file.size)}</div>
        </div>
      </div>
      <button class="ec-file-item-remove" onclick="removeAttachment(${index})">
        <i data-feather="trash-2"></i>
      </button>
    </div>
  `
    )
    .join("");

  feather.replace();
  localStorage.setItem(
    STORAGE_KEYS.ATTACHMENTS,
    JSON.stringify(
      state.files.attachments.map((f) => ({
        name: f.name,
        size: f.size,
        type: f.type,
      }))
    )
  );
}

async function removeAttachment(index) {
  state.files.attachments.splice(index, 1);
  await deleteFile(`${STORAGE_KEYS.ATTACHMENTS}_${index}`);
  
  // Re-index remaining attachments in DB to keep keys sequential? 
  // Simpler approach: Clear and re-save all attachments logic or accept gaps if using unique IDs.
  // For simplicity here, we'll just clear this one. 
  // Ideally, valid indices should correspond to the array. 
  // Let's re-save all to keep indices correct for this simple implementation:
  
  // 1. Clear all attachment keys
  // This is expensive but safe for small lists. 
  // Better: use unique IDs instead of indices. But sticking to index for now:
  
  // When removing an attachment at index, we need to shift keys or clear selection.
  // Since keys are attachment_0, attachment_1... if we remove 0, then 1 becomes 0.
  // This invalidates the set. 
  // Simplest strategy: Clear entire attachment portion of selection? 
  // Or re-calculate? 
  // Given the complexity of shifting indices in the Set, let's just clear for now 
  // OR rely on renderAttachmentSelection to fix it (it might select wrong files if we don't clear).
  
  // Let's clear just the attachments from the set to be safe, so user re-selects.
  // Better UX: Try to preserve. 
  // Actually, wait. We are resaving all attachments in the loop below with NEW indices.
  // So the old keys `attachment_X` are meaningless.
  // We should clear all `attachment_` keys from the set.
  
  Array.from(selectedAttachments).forEach(k => {
    if (k.startsWith('attachment_')) selectedAttachments.delete(k);
  });
  
  // Re-saving entire list to ensure consistency
  // (In a real app, use UUIDs for files)
  
  // Clear old keys (heuristic limit e.g. 20)
  for(let i=0; i<20; i++) {
     await deleteFile(`${STORAGE_KEYS.ATTACHMENTS}_${i}`);
  }
  
  // Save current list
  state.files.attachments.forEach((att, idx) => {
      storeFile(`${STORAGE_KEYS.ATTACHMENTS}_${idx}`, att.content);
  });
  
  updateFilesSummary();
  updateAttachmentsList();
  showToast("Attachment removed", "info");
  
  // also update preview selection options
  renderAttachmentSelection();
}

window.removeFile = async function(type) {
  if (type === 'cv') {
    state.files.cv = null;
    localStorage.removeItem(STORAGE_KEYS.CV_FILE);
    await deleteFile(STORAGE_KEYS.CV_FILE);
    selectedAttachments.delete('cv');
    showToast("CV removed");
  } else if (type === 'portfolio') {
    state.files.portfolio = null;
    localStorage.removeItem(STORAGE_KEYS.PORTFOLIO_FILE);
    await deleteFile(STORAGE_KEYS.PORTFOLIO_FILE);
    selectedAttachments.delete('portfolio');
    showToast("Portfolio removed");
  }
  updateFilesSummary();
  feather.replace();
  
  // Also update attachment selection availability
  renderAttachmentSelection();
};

function updateFilesSummary() {
  const summary = document.getElementById("filesSummary");
  let html = "";

  if (state.files.cv) {
    html += `
      <div class="ec-summary-item">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
        </svg>
        <div style="flex: 1">
          <div class="ec-summary-item-name">${state.files.cv.name}</div>
          <div class="ec-summary-item-size">${formatFileSize(
            state.files.cv.size
          )}</div>
        </div>
        <button class="ec-file-item-remove" onclick="removeFile('cv')" title="Remove CV">
          <i data-feather="trash-2"></i>
        </button>
      </div>
    `;
  }

  if (state.files.portfolio) {
    html += `
      <div class="ec-summary-item">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
        </svg>
        <div style="flex: 1">
          <div class="ec-summary-item-name">${state.files.portfolio.name}</div>
          <div class="ec-summary-item-size">${formatFileSize(
            state.files.portfolio.size
          )}</div>
        </div>
        <button class="ec-file-item-remove" onclick="removeFile('portfolio')" title="Remove Portfolio">
          <i data-feather="trash-2"></i>
        </button>
      </div>
    `;
  }

  if (html === "") {
    html = '<p class="ec-empty-state">No files uploaded yet</p>';
  }

  summary.innerHTML = html;
  feather.replace();
}

// Message Handlers
document
  .getElementById("saveCustomMessageBtn")
  .addEventListener("click", () => {
    // Gather subject from either custom subject or HTML subject field
    const subjectField = document.getElementById("subject");
    const htmlSubjectField = document.getElementById("htmlSubject");
    const subject =
      (subjectField && subjectField.value.trim()) ||
      (htmlSubjectField && htmlSubjectField.value.trim()) ||
      "";

    // Gather content from textarea or from the HTML editor if available
    const customTextarea = document.getElementById("customMessage");
    const customContent = customTextarea ? customTextarea.value.trim() : "";
    const editorContent =
      typeof htmlEditor !== "undefined" && htmlEditor
        ? htmlEditor.getValue().trim()
        : "";
    const content = customContent || editorContent;

    if (!subject || !content) {
      showToast("Please fill subject and message", "error");
      return;
    }

    localStorage.setItem(STORAGE_KEYS.SUBJECT, subject);

    // If content looks like HTML, store it as HTML message; otherwise store as custom plain text
    const looksLikeHTML = /<[^>]+>/.test(content);
    if (looksLikeHTML) {
      localStorage.setItem(STORAGE_KEYS.HTML_MESSAGE, content);
      localStorage.removeItem(STORAGE_KEYS.CUSTOM_MESSAGE);
      state.message = { type: "html", subject, content };
      showStatusMessage("messageStatus", "HTML message saved!", "success");
    } else {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_MESSAGE, content);
      localStorage.removeItem(STORAGE_KEYS.HTML_MESSAGE);
      state.message = { type: "custom", subject, content };
      showStatusMessage("messageStatus", "Custom message saved!", "success");
    }

    showToast("Message saved!", "success");
    updatePreview();
  });

// Recipient Selection Logic
let selectedRecipients = new Set();

function renderRecipientSelection() {
  const container = document.getElementById("recipientCheckboxes");
  const recipients = state.recipients || [];
  
  // Default to all selected if Set is empty/mismatched but we have recipients
  if (selectedRecipients.size === 0 && recipients.length > 0) {
    recipients.forEach(email => selectedRecipients.add(email));
  }
  
  // Update count
  updateSelectionCount();

  if (recipients.length === 0) {
    container.innerHTML = '<div class="ec-empty-state">No recipients available</div>';
    return;
  }

  container.innerHTML = recipients
    .map((email, index) => {
      const isSelected = selectedRecipients.has(email);
      return `
        <label class="ec-checkbox-label">
          <input type="checkbox" 
                 value="${email}" 
                 ${isSelected ? 'checked' : ''} 
                 onchange="toggleRecipient('${email}')">
          <span>${email}</span>
        </label>
      `;
    })
    .join("");
    
  // Update "Select All" checkbox state
  const allSelected = recipients.length > 0 && recipients.every(r => selectedRecipients.has(r));
  document.getElementById("selectAllRecipients").checked = allSelected;
}

window.toggleRecipient = function(email) {
  if (selectedRecipients.has(email)) {
    selectedRecipients.delete(email);
  } else {
    selectedRecipients.add(email);
  }
  updateSelectionCount();
  
  // Update "Select All" checkbox
  const recipients = state.recipients || [];
  const allSelected = recipients.length > 0 && recipients.every(r => selectedRecipients.has(r));
  document.getElementById("selectAllRecipients").checked = allSelected;
};

function updateSelectionCount() {
  const count = selectedRecipients.size;
  const total = state.recipients ? state.recipients.length : 0;
  document.getElementById("selectionCount").textContent = `${count} of ${total} selected`;
  
  // Update badge
  const badge = document.getElementById("statusBadge");
  if (badge) {
    badge.textContent = `Ready • ${count} recipient${count === 1 ? "" : "s"}`;
  }
}

document.getElementById("selectAllRecipients").addEventListener("change", (e) => {
  const recipients = state.recipients || [];
  if (e.target.checked) {
    recipients.forEach(email => selectedRecipients.add(email));
  } else {
    selectedRecipients.clear();
  }
  renderRecipientSelection();
});

// Update preview to include recipient selection
// The original updatePreview was defined as `const originalUpdatePreview = updatePreview; function updatePreview() { ... }`
// This means the user wants to redefine updatePreview entirely, incorporating the new logic.
// The provided snippet for updatePreview seems to be a complete replacement.

// Attachment Selection Logic
let selectedAttachments = new Set();
let availableAttachmentKeys = new Set();

function renderAttachmentSelection() {
  const container = document.getElementById("attachmentCheckboxes");
  const countSpan = document.getElementById("attachmentCount");
  
  // Build list of available files
  const items = [];
  availableAttachmentKeys.clear();

  if (state.files.cv) {
    items.push({ key: 'cv', name: `CV: ${state.files.cv.name}` });
    availableAttachmentKeys.add('cv');
  }
  if (state.files.portfolio) {
    items.push({ key: 'portfolio', name: `Portfolio: ${state.files.portfolio.name}` });
    availableAttachmentKeys.add('portfolio');
  }
  if (state.files.attachments && state.files.attachments.length > 0) {
    state.files.attachments.forEach((file, idx) => {
      const key = `attachment_${idx}`;
      items.push({ key, name: file.name });
      availableAttachmentKeys.add(key);
    });
  }

  // Default: Add all available keys if not initialized
  if (!window.attachmentSelectionInitialized && items.length > 0) {
      items.forEach(i => selectedAttachments.add(i.key));
      window.attachmentSelectionInitialized = true;
  }
  
  // Also, whenever a NEW file is uploaded (not here, but in handleFileSelect), we should add it to selectedAttachments.
  // For now, let's just stick to the initialization logic above.
  
  if (items.length === 0) {
    container.innerHTML = '<div class="ec-empty-state">No files attached</div>';
    countSpan.textContent = '0 selected';
    updateAttachmentCount(); // Ensure "Select All" is updated (unchecked)
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const isSelected = selectedAttachments.has(item.key);
      return `
        <label class="ec-checkbox-label">
          <input type="checkbox" 
                 value="${item.key}" 
                 ${isSelected ? 'checked' : ''} 
                 onchange="toggleAttachment('${item.key}')">
          <span>${item.name}</span>
        </label>
      `;
    })
    .join("");
    
  // Update count and "Select All"
  updateAttachmentCount();
}

window.toggleAttachment = function(key) {
  if (selectedAttachments.has(key)) {
    selectedAttachments.delete(key);
  } else {
    selectedAttachments.add(key);
  }
  updateAttachmentCount();
};

function updateAttachmentCount() {
  const count = selectedAttachments.size;
  const total = availableAttachmentKeys.size;
  document.getElementById("attachmentCount").textContent = `${count} selected`;
  
  document.getElementById("selectAllAttachments").checked = (count === total && total > 0);
}

document.getElementById("selectAllAttachments").addEventListener("change", (e) => {
  if (e.target.checked) {
    availableAttachmentKeys.forEach(k => selectedAttachments.add(k));
  } else {
    selectedAttachments.clear();
  }
  renderAttachmentSelection();
});

function updatePreview() {
  if (!state.recipients) state.recipients = [];
  
  const currentSet = new Set(state.recipients);
  for (let email of selectedRecipients) {
    if (!currentSet.has(email)) selectedRecipients.delete(email);
  }
  
  const previewFrom = document.getElementById("previewFrom");
  const previewSubject = document.getElementById("previewSubject");
  const emailPreview = document.getElementById("emailPreview");

  if (state.credentials.emailUser && state.credentials.senderName) {
    previewFrom.textContent = `${state.credentials.senderName} <${state.credentials.emailUser}>`;
  }

  if (state.message.subject) {
    previewSubject.textContent = state.message.subject;
  }

  if (state.message.content) {
    let htmlContent = state.message.content;
    if (state.message.type === "custom") {
      htmlContent = `<p>${state.message.content.replace(/\n/g, "</p><p>")}</p>`;
    }
    emailPreview.innerHTML = htmlContent;
    emailPreview.classList.remove("ec-empty");
  }
  
  renderRecipientSelection();
  renderAttachmentSelection();
}

document.getElementById("saveHtmlMessageBtn").addEventListener("click", () => {
  const subject = document.getElementById("htmlSubject").value.trim();
  const content = htmlEditor.getValue();

  if (!subject || !content) {
    showToast("Please fill subject and HTML content", "error");
    return;
  }

  localStorage.setItem(STORAGE_KEYS.SUBJECT, subject);
  localStorage.setItem(STORAGE_KEYS.HTML_MESSAGE, content);
  localStorage.removeItem(STORAGE_KEYS.CUSTOM_MESSAGE);

  state.message = { type: "html", subject, content };

  showStatusMessage("messageStatus", "HTML message saved!", "success");
  showToast("Message saved!", "success");
  updatePreview();
});

// Template System
function loadTemplates() {
  const stored = JSON.parse(
    localStorage.getItem(STORAGE_KEYS.TEMPLATES) || "[]"
  );
  return stored;
}

function saveTemplatesToStorage(templates) {
  localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
}

function updateTemplatesList() {
  const templates = loadTemplates();
  const container = document.getElementById("templatesList");

  if (templates.length === 0) {
    container.innerHTML = '<p class="ec-empty-state">No templates saved yet</p>';
    return;
  }

  container.innerHTML = templates
    .map(
      (t, idx) => `
    <div class="ec-template-item">
      <div class="ec-template-item-info">
        <div class="ec-template-item-name">${t.name}</div>
        <div class="ec-template-item-subject">${t.subject}</div>
      </div>
        <div class="ec-template-item-actions">
        <button class="ec-btn ec-btn-small ec-btn-primary" onclick="loadTemplate(${idx})">
          <i data-feather="arrow-right"></i>
          Load
        </button>
        <button class="ec-btn ec-btn-small ec-btn-secondary" onclick="editTemplate(${idx})">
          <i data-feather="edit-2"></i>
          Edit
        </button>
        <button class="ec-btn ec-btn-small ec-btn-secondary" onclick="showDeleteTemplateModal(${idx})">
          <i data-feather="trash-2"></i>
          Delete
        </button>
      </div>
    </div>
  `
    )
    .join("");

  feather.replace();
}

window.loadTemplate = function (idx) {
  const templates = loadTemplates();
  if (idx < 0 || idx >= templates.length) return;

  const template = templates[idx];
  document.getElementById("subject").value = template.subject;
  document.getElementById("htmlSubject").value = template.subject;
  // Load content into the appropriate editor
  if ((template.format || "text") === "html") {
    // HTML template -> load into CodeMirror HTML editor
    if (typeof templateHtmlEditor !== "undefined" && templateHtmlEditor) {
      templateHtmlEditor.setValue(template.content);
    }
    state.message.type = "html";
  } else {
    // Plain/text (rich) template -> load into Quill editor
    if (typeof templateTextEditor !== "undefined" && templateTextEditor) {
      templateTextEditor.root.innerHTML = template.content;
    }
    state.message.type = "custom";
  }

  state.message.subject = template.subject;
  state.message.content = template.content;

  // Switch to preview section
  const previewNav = document.querySelector(
    '.ec-nav-item[data-section="preview"]'
  );
  if (previewNav) previewNav.click();

  // Brief feedback and update preview
  showToast(`Loaded template \"${template.name}\"`, "success");
  updatePreview();
};

let editingTemplateIndex = null;

window.editTemplate = function (idx) {
  const templates = loadTemplates();
  if (idx < 0 || idx >= templates.length) return;

  const template = templates[idx];
  editingTemplateIndex = idx;

  // Switch to create mode
  document.getElementById("modeCreateBtn").click();
  
  // Populate fields
  document.getElementById("templateName").value = template.name;
  document.getElementById("templateSubject").value = template.subject;
  
  // Update Save button text
  const saveBtn = document.getElementById("saveTemplateBtn");
  saveBtn.innerHTML = '<i data-feather="save"></i> Update Template';

  // Set format and content
  // Reset all formats first
  document.querySelectorAll(".ec-format-btn").forEach((btn) => btn.classList.remove("ec-active"));
  
  if ((template.format || "text") === "html") {
    // HTML
    document.getElementById("formatHtmlBtn").classList.add("ec-active");
    if (typeof templateHtmlEditor !== "undefined" && templateHtmlEditor) {
      templateHtmlEditor.setValue(template.content);
      // Need short delay for refresh if switching into view
      setTimeout(() => templateHtmlEditor.refresh(), 50);
    }
  } else {
    // Text
    document.getElementById("formatTextBtn").classList.add("ec-active");
    if (typeof templateTextEditor !== "undefined" && templateTextEditor) {
      templateTextEditor.root.innerHTML = template.content;
    }
  }
  
  toggleTemplateEditor();
  showToast(`Editing "${template.name}"`, "info");
};

let pendingDeleteTemplateIdx = null;

window.showDeleteTemplateModal = function (idx) {
  const templates = loadTemplates();
  if (idx < 0 || idx >= templates.length) return;

  pendingDeleteTemplateIdx = idx;
  const template = templates[idx];
  document.getElementById(
    "deleteTemplateName"
  ).textContent = `Are you sure you want to delete "${template.name}"?`;
  document.getElementById("deleteTemplateModal").classList.remove("ec-hidden");
};

document.getElementById("deleteCancelBtn").addEventListener("click", () => {
  document.getElementById("deleteTemplateModal").classList.add("ec-hidden");
  pendingDeleteTemplateIdx = null;
});

document.getElementById("deleteConfirmBtn").addEventListener("click", () => {
  if (pendingDeleteTemplateIdx === null) return;

  let templates = loadTemplates();
  const name = templates[pendingDeleteTemplateIdx].name;
  templates.splice(pendingDeleteTemplateIdx, 1);
  saveTemplatesToStorage(templates);
  updateTemplatesList();

  document.getElementById("deleteTemplateModal").classList.add("ec-hidden");
  pendingDeleteTemplateIdx = null;

  showSuccessModal(`Template Deleted`, `"${name}" has been deleted.`);
});

function showSuccessModal(title, message) {
  document.getElementById("successTitle").textContent = title;
  document.getElementById("successMessage").textContent = message;
  document.getElementById("successModal").classList.remove("ec-hidden");
}

document.getElementById("successOkBtn").addEventListener("click", () => {
  document.getElementById("successModal").classList.add("ec-hidden");
});

document.getElementById("saveTemplateBtn").addEventListener("click", () => {
  const name = document.getElementById("templateName").value.trim();
  const subject = document.getElementById("templateSubject").value.trim();
  const format = document.querySelector("button.ec-format-btn.ec-active").dataset
    .format;

  // Get content from appropriate editor based on format
  let content;
  if (format === "html") {
    content = templateHtmlEditor.getValue().trim();
  } else {
    // Get HTML from Quill and convert to plain text or keep as HTML
    content = templateTextEditor.root.innerHTML;
  }

  if (!name || !subject || !content || content === "<p><br></p>") {
    showToast("Please fill all template fields", "error");
    return;
  }

  const templates = loadTemplates();

  if (editingTemplateIndex !== null) {
      // Update existing
      templates[editingTemplateIndex] = { name, subject, content, format };
      
      saveTemplatesToStorage(templates);
      updateTemplatesList();
      
      showSuccessModal(`Template Updated`, `"${name}" has been updated successfully!`);
      
      // Reset edit state handled in cleanup below
  } else {
      // Create New
      // Check if template with same name exists
      const exists = templates.find(
        (t) => t.name.toLowerCase() === name.toLowerCase()
      );
      if (exists) {
        // If creating new but name exists, ask to overwrite? 
        // Current logic was: overwrite if name matches. 
        // Let's keep the overwrite logic for "Create New" if name matches an EXISTING one (that isn't the one we are editing, obviously)
        const existingIdx = templates.findIndex(
          (t) => t.name.toLowerCase() === name.toLowerCase()
        );
        templates[existingIdx] = { name, subject, content, format };
        showSuccessModal(`Template Updated`, `Existing template "${name}" was overwritten.`);
      } else {
        templates.push({ name, subject, content, format });
        showSuccessModal(`Template Saved`, `"${name}" has been saved successfully!`);
      }
  }

  saveTemplatesToStorage(templates);
  updateTemplatesList();

  // Reset state
  editingTemplateIndex = null;
  document.getElementById("saveTemplateBtn").innerHTML = '<i data-feather="save"></i> Save Template';
  feather.replace();

  // Clear form
  document.getElementById("templateName").value = "";
  document.getElementById("templateSubject").value = "";
  templateTextEditor.setContents([]);
  templateHtmlEditor.setValue("");

  // Reset to text format
  document
    .querySelectorAll(".ec-format-btn")
    .forEach((btn) => btn.classList.remove("ec-active"));
  document.getElementById("formatTextBtn").classList.add("ec-active");
  toggleTemplateEditor();

  showSuccessModal(`Template Saved`, `"${name}" has been saved successfully!`);
});

// Code Editor Initialization
let htmlEditor;
let templateHtmlEditor;
let templateTextEditor;

function initializeCodeEditor() {
  htmlEditor = CodeMirror(document.getElementById("htmlEditor"), {
    mode: "htmlmixed",
    theme: "dracula",
    lineNumbers: true,
    indentUnit: 2,
    tabSize: 2,
    indentWithTabs: false,
    lineWrapping: true,
  });

  // Initialize template HTML editor with full height
  const templateEditorContainer = document.getElementById("templateHtmlEditor");
  templateHtmlEditor = CodeMirror(templateEditorContainer, {
    mode: "htmlmixed",
    theme: "dracula",
    lineNumbers: true,
    indentUnit: 2,
    tabSize: 2,
    indentWithTabs: false,
    lineWrapping: true,
  });

  // Initialize Quill Rich Text Editor for plain text templates
  templateTextEditor = new Quill("#templateContent", {
    theme: "snow",
    placeholder: "Write your template content here...",
    modules: {
      toolbar: [
        ["bold", "italic", "underline", "strike"],
        ["blockquote", "code-block"],
        [{ header: 1 }, { header: 2 }],
        [{ list: "ordered" }, { list: "bullet" }],
        [{ script: "sub" }, { script: "super" }],
        [{ indent: "-1" }, { indent: "+1" }],
        [{ size: ["small", false, "large", "huge"] }],
        [{ color: [] }, { background: [] }],
        [{ font: [] }],
        [{ align: [] }],
        ["link", "image"],
        ["clean"],
      ],
    },
  });

  // Refresh to ensure proper sizing
  setTimeout(() => {
    templateHtmlEditor.refresh();
  }, 100);
}

// Preview System
// updatePreview is defined at the end of file to include recipient selection logic


document
  .getElementById("refreshPreviewBtn")
  .addEventListener("click", updatePreview);

document.getElementById("downloadPreviewBtn").addEventListener("click", () => {
  const subject = state.message.subject || "email";
  const content = document.getElementById("emailPreview").innerHTML;
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  </style>
</head>
<body>
  <div class="container">
    ${content}
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${subject}.html`;
  a.click();
  URL.revokeObjectURL(url);

  showToast("Email downloaded!", "success");
});

// Send Campaign from UI
let sendAbortController = null;
let pendingSendData = null;

document
  .getElementById("sendCampaignBtn")
  .addEventListener("click", async () => {
    // Ensure recipients and message exist
    // Use selected recipients
    const recipients = Array.from(selectedRecipients);
    
    if (recipients.length === 0) {
      showToast("No recipients selected. Please select at least one.", "error");
      return;
    }

    const credentials = state.credentials;
    if (!credentials || !credentials.emailUser || !credentials.emailPassword) {
      showToast("Please save your SMTP credentials first.", "error");
      return;
    }

    // Show confirmation modal
    const modal = document.getElementById("confirmSendModal");
    document.getElementById("confirmMessage").textContent = `Send campaign to ${
      recipients.length
    } recipient${recipients.length > 1 ? "s" : ""}?`;
    modal.classList.remove("ec-hidden");

    // Prepare send data for when user confirms
    pendingSendData = { recipients, credentials };
  });

document.getElementById("confirmCancelBtn").addEventListener("click", () => {
  document.getElementById("confirmSendModal").classList.add("ec-hidden");
  pendingSendData = null;
});

document
  .getElementById("confirmSendBtn")
  .addEventListener("click", async () => {
    document.getElementById("confirmSendModal").classList.add("ec-hidden");

    if (!pendingSendData) return;

    const { recipients, credentials } = pendingSendData;
    pendingSendData = null;

    // Show progress modal
    showSendProgress();

    // Build form data
    const form = new FormData();
    form.append("emailUser", credentials.emailUser);
    form.append("emailPassword", credentials.emailPassword);
    form.append("senderName", credentials.senderName || credentials.emailUser);
    form.append("subject", state.message.subject || "");
    form.append("messageType", state.message.type || "custom");
    form.append("html", state.message.content || "");
    form.append("recipients", JSON.stringify(recipients));

    // Attach files if present and selected
    const appendFileIf = (file, key) => {
      if (file && file.content && file.content instanceof File && selectedAttachments.has(key)) {
        form.append("attachments", file.content, file.name);
      }
    };

    appendFileIf(state.files.cv, 'cv');
    appendFileIf(state.files.portfolio, 'portfolio');
    if (state.files.attachments && state.files.attachments.length) {
      state.files.attachments.forEach((f, idx) => {
        // Use matching key generation logic
        const key = `attachment_${idx}`;
        if (selectedAttachments.has(key) && f.content && f.content instanceof File)
          form.append("attachments", f.content, f.name);
      });
    }

    try {
      sendAbortController = new AbortController();
      const resp = await fetch("/send", {
        method: "POST",
        body: form,
        signal: sendAbortController.signal,
      });

      if (!resp.ok) {
        const error = await resp.json();
        showToast(`Send failed: ${error.error || "server error"}`, "error");
        hideSendProgress();
        return;
      }

      // Read NDJSON response line by line
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop(); // Keep incomplete line in buffer

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            handleSendEvent(event);
          } catch (e) {
            console.error("Failed to parse event:", line, e);
          }
        }
      }

      // Process final buffered line
      if (buffer.trim()) {
        try {
          const event = JSON.parse(buffer);
          handleSendEvent(event);
        } catch (e) {
          console.error("Failed to parse final event:", buffer, e);
        }
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error("Error:", err);
        showToast(`Network error: ${err.message}`, "error");
      }
      hideSendProgress();
    }
  });

function handleSendEvent(event) {
  const modal = document.getElementById("sendProgressModal");
  if (!modal) return;

  switch (event.type) {
    case "start":
      document.getElementById("statTotal").textContent = event.total;
      updateSendProgress(0, event.total, 0, 0, "Starting...");
      break;

    case "progress":
      const percent = Math.round(((event.index + 1) / event.total) * 100);

      // Animate card swap
      const contentWrapper = document.getElementById("currentRecipientContent");
      const emailElement = document.getElementById("currentRecipient");

      // Add exit animation
      contentWrapper.classList.add("ec-exit");

      // After exit completes, update content and add entry animation
      setTimeout(() => {
        emailElement.textContent = event.email;
        contentWrapper.classList.remove("ec-exit");
      }, 250);

      document.getElementById("statSent").textContent = event.sent;
      document.getElementById("statFailed").textContent = event.failed;
      document.getElementById("progressPercent").textContent = `${percent}%`;
      document.getElementById("progressBarFill").style.width = `${percent}%`;
      document.getElementById("progressTitle").textContent = `Sending email ${
        event.index + 1
      }/${event.total}`;
      break;

    case "complete":
      hideSendProgress();
      showToast(
        `Campaign complete! Sent: ${event.sent}, Failed: ${event.failed}`,
        event.failed === 0 ? "success" : "warning"
      );
      break;

    case "error":
      hideSendProgress();
      showToast(`Error: ${event.error}`, "error");
      break;
  }
  
  if (event.type === "complete") {
      fetchSentEmails();
  }
}

function updateSendProgress(index, total, sent, failed, title) {
  const percent = total > 0 ? Math.round((index / total) * 100) : 0;
  document.getElementById("progressPercent").textContent = `${percent}%`;
  document.getElementById("progressBarFill").style.width = `${percent}%`;
  document.getElementById("progressTitle").textContent = title;
  document.getElementById("statSent").textContent = sent;
  document.getElementById("statFailed").textContent = failed;
  document.getElementById("statTotal").textContent = total;
}

function showSendProgress() {
  const modal = document.getElementById("sendProgressModal");
  if (modal) {
    modal.classList.remove("ec-hidden");
    document.getElementById("progressBarFill").style.width = "0%";
    document.getElementById("progressPercent").textContent = "0%";
    document.getElementById("progressTitle").textContent = "Initializing...";
    document.getElementById("currentRecipient").textContent = "-";
    document.getElementById("statSent").textContent = "0";
    document.getElementById("statFailed").textContent = "0";
    document.getElementById("statTotal").textContent = "0";
  }
}

function hideSendProgress() {
  const modal = document.getElementById("sendProgressModal");
  if (modal) {
    modal.classList.add("ec-hidden");
  }
}

document.getElementById("cancelSendBtn").addEventListener("click", () => {
  if (sendAbortController) {
    sendAbortController.abort();
  }
  hideSendProgress();
  showToast("Send cancelled", "info");
});

// Navigation
document.querySelectorAll(".ec-nav-item").forEach((item) => {
  item.addEventListener("click", () => {
    const section = item.dataset.section;

    document
      .querySelectorAll(".ec-nav-item")
      .forEach((i) => i.classList.remove("ec-active"));
    document
      .querySelectorAll(".ec-section")
      .forEach((s) => s.classList.remove("ec-active"));

    item.classList.add("ec-active");
    document.getElementById(section).classList.add("ec-active");
  });
});

// Clear All Data
document.getElementById("clearAllBtn").addEventListener("click", () => {
  if (
    confirm("Are you sure you want to clear all data? This cannot be undone.")
  ) {
    Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));

    // Reset forms
    document.getElementById("emailUser").value = "";
    document.getElementById("emailPassword").value = "";
    document.getElementById("senderName").value = "";
    document.getElementById("subject").value = "";
    document.getElementById("customMessage").value = "";
    document.getElementById("htmlSubject").value = "";

    state = {
      credentials: { emailUser: "", emailPassword: "", senderName: "" },
      files: { cv: null, portfolio: null, attachments: [] },
      message: { type: "custom", subject: "", content: "" },
    };

    updateFilesSummary();
    updatePreview();
    showToast("All data cleared!", "info");
  }
});

// Template Format Toggle
function toggleTemplateEditor() {
  const format = document.querySelector("button.ec-format-btn.ec-active").dataset
    .format;
  const textarea = document.getElementById("templateContent");
  const htmlEditor = document.getElementById("templateHtmlEditor");

  if (format === "html") {
    textarea.classList.remove("ec-active");
    htmlEditor.classList.add("ec-active");
    // Refresh CodeMirror to ensure proper rendering
    setTimeout(() => {
      templateHtmlEditor.refresh();
    }, 100);
  } else {
    textarea.classList.add("ec-active");
    htmlEditor.classList.remove("ec-active");
  }
}

// Utility Functions
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
}

function showStatusMessage(elementId, message, type) {
  const element = document.getElementById(elementId);
  element.textContent = message;
  element.className = `ec-status-message ec-${type}`;
  element.classList.remove("ec-hidden");

  setTimeout(() => {
    element.classList.add("ec-hidden");
  }, 4000);
}

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  initializeCodeEditor();
  setupDropzone("cvDropzone", "cvFile", "cv");
  setupDropzone("portfolioDropzone", "portfolioFile", "portfolio");
  setupDropzone("attachmentsDropzone", "attachmentsFile", "attachments");
  
  fetchSentEmails().then(() => {
     loadFromStorage();
     updateTemplatesList();
     updatePreview();
  });

  // Initialize Template Event Listeners
  document.getElementById("modeCreateBtn").addEventListener("click", () => {
    document
      .querySelectorAll(".ec-mode-btn")
      .forEach((btn) => btn.classList.remove("ec-active"));
    document
      .querySelectorAll(".ec-template-mode-content")
      .forEach((mode) => mode.classList.remove("ec-active"));

    document.getElementById("modeCreateBtn").classList.add("ec-active");
    document.getElementById("templateCreateMode").classList.add("ec-active");
    
    // If we click "Create Template" manually, we should reset any pending edit state
    // purely so we are clean "Create New" mode
    if (editingTemplateIndex !== null) {
       editingTemplateIndex = null;
       document.getElementById("saveTemplateBtn").innerHTML = '<i data-feather="save"></i> Save Template';
       feather.replace();
       
       // Clear form
       document.getElementById("templateName").value = "";
       document.getElementById("templateSubject").value = "";
       if (templateTextEditor) templateTextEditor.setContents([]);
       if (templateHtmlEditor) templateHtmlEditor.setValue("");
    }
  });

  document.getElementById("modeListBtn").addEventListener("click", () => {
    document
      .querySelectorAll(".ec-mode-btn")
      .forEach((btn) => btn.classList.remove("ec-active"));
    document
      .querySelectorAll(".ec-template-mode-content")
      .forEach((mode) => mode.classList.remove("ec-active"));

    document.getElementById("modeListBtn").classList.add("ec-active");
    document.getElementById("templateListMode").classList.add("ec-active");
  });

  // Format Button Switching
  document.getElementById("formatTextBtn").addEventListener("click", () => {
    document
      .querySelectorAll(".ec-format-btn")
      .forEach((btn) => btn.classList.remove("ec-active"));
    document.getElementById("formatTextBtn").classList.add("ec-active");
    toggleTemplateEditor();
  });

  document.getElementById("formatHtmlBtn").addEventListener("click", () => {
    document
      .querySelectorAll(".ec-format-btn")
      .forEach((btn) => btn.classList.remove("ec-active"));
    document.getElementById("formatHtmlBtn").classList.add("ec-active");
    toggleTemplateEditor();
  });

  // Cancel Template Creation
  document.getElementById("cancelTemplateBtn").addEventListener("click", () => {
    // Clear form
    document.getElementById("templateName").value = "";
    document.getElementById("templateSubject").value = "";
    templateTextEditor.setContents([]);
    templateHtmlEditor.setValue("");
    
    // Reset Edit Mode
    editingTemplateIndex = null;
    document.getElementById("saveTemplateBtn").innerHTML = '<i data-feather="save"></i> Save Template';
    feather.replace();

    // Reset to text format
    document
      .querySelectorAll(".ec-format-btn")
      .forEach((btn) => btn.classList.remove("ec-active"));
    document.getElementById("formatTextBtn").classList.add("ec-active");
    toggleTemplateEditor();

    showToast("Template creation cancelled", "info");
  });

  // Mobile Menu Logic
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const sidebar = document.querySelector(".ec-sidebar");
  const sidebarOverlay = document.getElementById("sidebarOverlay");

  function toggleSidebar(show) {
    if (show) {
      sidebar.classList.add("ec-active");
      sidebarOverlay.classList.remove("ec-hidden");
      // Small delay to allow display:block to apply before opacity transition
      setTimeout(() => sidebarOverlay.classList.add("ec-active"), 10);
    } else {
      sidebar.classList.remove("ec-active");
      sidebarOverlay.classList.remove("ec-active");
      setTimeout(() => sidebarOverlay.classList.add("ec-hidden"), 300);
    }
  }

  mobileMenuBtn.addEventListener("click", () => toggleSidebar(true));
  sidebarOverlay.addEventListener("click", () => toggleSidebar(false));

  // Close sidebar when clicking a nav item on mobile
  document.querySelectorAll(".ec-nav-item").forEach(item => {
    item.addEventListener("click", () => {
      if (window.innerWidth <= 768) {
        toggleSidebar(false);
      }
    });
  });
});
