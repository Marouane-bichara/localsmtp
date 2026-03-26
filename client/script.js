function extractEmails(text) {
    // Improved regex to capture emails
    // Matches standard email pattern
    const regex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;
    return text.match(regex) || [];
}

function cleanEmails() {
    const input = document.getElementById("emailInput").value;
    const inputLines = input.split("\n");
    
    // Update input count
    document.getElementById("inputCount").textContent = `${inputLines.length} lines`;

    const validEmails = [];
    const duplicates = [];
    const invalidLines = [];
    const seen = new Set();

    // Process each line
    for (let line of inputLines) {
        const trimmedLine = line.trim();
        if (!trimmedLine) continue; // Skip empty lines

        const emailsInLine = extractEmails(trimmedLine);

        if (emailsInLine.length === 0) {
            invalidLines.push(trimmedLine);
        } else {
            for (let email of emailsInLine) {
                const lowerEmail = email.toLowerCase();
                
                // Extra validation: avoid double dots or starting/ending with dot
                if (lowerEmail.includes('..') || lowerEmail.startsWith('.') || lowerEmail.endsWith('.')) {
                    invalidLines.push(trimmedLine); 
                    continue; 
                }

                if (seen.has(lowerEmail)) {
                    duplicates.push(lowerEmail);
                } else {
                    seen.add(lowerEmail);
                    validEmails.push(lowerEmail);
                }
            }
        }
    }

    // Sort Results
    validEmails.sort();
    duplicates.sort();
    // Invalid lines kept in order or sorted? Let's keep original order for context, or sort?
    // Usually invalid lines are better kept in order to find them in source, but sorting helps grouping. 
    // Let's sort to be consistent.
    invalidLines.sort();

    // Update Output Areas
    document.getElementById("emailOutput").value = validEmails.join("\n");
    document.getElementById("duplicatesOutput").value = duplicates.join("\n");
    document.getElementById("invalidOutput").value = invalidLines.join("\n");

    // Update Badges
    document.getElementById("validCount").textContent = validEmails.length;
    document.getElementById("duplicateCount").textContent = duplicates.length;
    document.getElementById("invalidCount").textContent = invalidLines.length;

    showStatus(`Processed ${inputLines.length} lines. Found ${validEmails.length} unique emails.`, 'success');
}

function clearInput() {
    document.getElementById("emailInput").value = "";
    document.getElementById("emailOutput").value = "";
    document.getElementById("duplicatesOutput").value = "";
    document.getElementById("invalidOutput").value = "";
    
    document.getElementById("inputCount").textContent = "0 lines";
    document.getElementById("validCount").textContent = "0";
    document.getElementById("duplicateCount").textContent = "0";
    document.getElementById("invalidCount").textContent = "0";
    
    document.getElementById("statusMessage").classList.add("hidden");
}

async function copyToClipboard(elementId) {
    const copyText = document.getElementById(elementId);
    if (!copyText.value) {
        showStatus("Nothing to copy!", "error");
        return;
    }

    try {
        await navigator.clipboard.writeText(copyText.value);
        showStatus("Copied to clipboard!", "success");
    } catch (err) {
        // Fallback for older browsers
        copyText.select();
        document.execCommand("copy");
        showStatus("Copied to clipboard!", "success");
    }
}

function showStatus(message, type = 'success') {
    const statusEl = document.getElementById("statusMessage");
    statusEl.textContent = message;
    statusEl.className = `status-bar ${type}`;
    statusEl.classList.remove("hidden");

    // Auto hide after 3 seconds
    setTimeout(() => {
        statusEl.classList.add("hidden");
    }, 3000);
}
