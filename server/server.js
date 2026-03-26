import "dotenv/config";
import express from "express";
import multer from "multer";
import cors from "cors";
import nodemailer from "nodemailer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Precise Gmail limits for 100 emails per hour
const GMAIL_LIMITS = {
  HOURLY_LIMIT: 100, // Not strictly enforced in this loop but good for reference
  EMAILS_PER_BATCH: 10,
  MIN_DELAY: 500,
  BATCH_DELAY: 5000,
  HOURLY_RESET_TIME: 3600000,
  SAFETY_BUFFER: 5,
};

const SENT_EMAILS_FILE = path.join(__dirname, "data", "sent_emails.json");

// Helper to save sent emails
// Helper to save sent emails
function saveSentEmails(newEmails) {
  try {
    let sentEmails = [];
    try {
      if (fs.existsSync(SENT_EMAILS_FILE)) {
          const data = fs.readFileSync(SENT_EMAILS_FILE, "utf-8");
          sentEmails = JSON.parse(data);
      }
    } catch (error) {
       // If file doesn't exist or is invalid, start with empty array
    }
    
    // Merge and unique
    const updatedSet = new Set([...sentEmails, ...newEmails]);
    const updatedList = Array.from(updatedSet);
    
    fs.writeFileSync(SENT_EMAILS_FILE, JSON.stringify(updatedList, null, 2));
  } catch (err) {
    console.error("Error saving sent emails:", err);
  }
}

// Progress bar function
function updateProgressBar(current, total, emailsSent) {
  const timePercent = Math.round((current / total) * 100);
  const timeFilledLength = Math.round((50 * current) / total);
  const timeBar =
    "█".repeat(timeFilledLength) + "░".repeat(50 - timeFilledLength);

  const emailPercent = Math.round((emailsSent / total) * 100);
  const emailFilledLength = Math.round((50 * emailsSent) / total);
  const emailBar =
    "█".repeat(emailFilledLength) + "░".repeat(50 - emailFilledLength);

  process.stdout.write(
    `\r[Time: ${timeBar}] ${timePercent}% | Progress: ${current}/${total}\n`
  );
  process.stdout.write(
    `[Emails: ${emailBar}] ${emailPercent}% | Sent: ${emailsSent}/${total}`
  );
  // Move cursor up one line to allow overwriting the two lines
  process.stdout.write("\x1B[1A");
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files (UI)
app.use(express.static(path.join(__dirname, "../client")));

// Multer setup for attachments
const storage = multer.memoryStorage();
const upload = multer({ storage });

// Get sent emails endpoint
// Get sent emails endpoint
app.get("/sent-emails", (req, res) => {
  try {
    if (fs.existsSync(SENT_EMAILS_FILE)) {
      const data = fs.readFileSync(SENT_EMAILS_FILE, "utf-8");
      res.json(JSON.parse(data));
    } else {
      res.json([]);
    }
  } catch (error) {
    // Return empty array if file doesn't exist
    res.json([]);
  }
});

// Server-Sent Events endpoint for real-time progress
app.post("/send", upload.array("attachments"), async (req, res) => {
  try {
   

    const emailUser = req.body.emailUser?.trim();
    const emailPassword = req.body.emailPassword?.trim();
    const senderName = req.body.senderName?.trim() || emailUser;
    const subject = req.body.subject?.trim() || "No subject";
    const messageType = req.body.messageType || "html";
    const html = req.body.html?.trim() || "";
    let recipients = [];

    try {
      recipients = JSON.parse(req.body.recipients || "[]");
    } catch (e) {
      recipients = req.body.recipients ? [req.body.recipients] : [];
    }



    // If using environment variables, we might not get them in the body, so check both
    if (!emailUser || !emailPassword) {
      return res.status(400).json({ error: "Missing email credentials" });
    }
    if (!recipients || recipients.length === 0) {
      return res.status(400).json({ error: "No recipients provided" });
    }


    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: emailUser, pass: emailPassword },
    });

    // Verify connection
    await transporter.verify();

    // Convert files to nodemailer attachment objects
    const files = (req.files || []).map((f) => ({
      filename: f.originalname,
      content: f.buffer,
    }));

    const results = {
      sent: 0,
      failed: 0,
      errors: [],
      total: recipients.length,
    };

    // Set response header for SSE
    res.setHeader("Content-Type", "application/x-ndjson");
    res.setHeader("Transfer-Encoding", "chunked");

    // Send start event
    res.write(
      JSON.stringify({ type: "start", total: recipients.length }) + "\n"
    );

    // Send sequentially to each recipient
    for (let i = 0; i < recipients.length; i++) {
      const to = recipients[i];
      try {

        // Send progress update before sending
        res.write(
          JSON.stringify({
            type: "progress",
            index: i,
            email: to,
            sent: results.sent,
            failed: results.failed,
            total: results.total,
          }) + "\n"
        );

        // Send email
        // Send email
        await transporter.sendMail({
          from: { name: senderName, address: emailUser },
          to,
          subject,
          html: messageType === "html" ? html : undefined,
          text: messageType === "text" ? html : undefined,
          attachments: files,
        });

        results.sent++;
        if (!results.successfulRecipients) results.successfulRecipients = [];
        results.successfulRecipients.push(to);

        // Update console progress bar
        updateProgressBar(i + 1, recipients.length, results.sent);

        // DELAY LOGIC
        // 1. Batch delay
        if (
          (i + 1) % GMAIL_LIMITS.EMAILS_PER_BATCH === 0 &&
          i + 1 < recipients.length
        ) {

          await new Promise((resolve) =>
            setTimeout(resolve, GMAIL_LIMITS.BATCH_DELAY)
          );
        }

        // 2. Random delay between emails (User requested "random of 5s")
        // Generates a random delay strictly less than 5000ms + MIN_DELAY buffer
        const randomDelay =
          Math.floor(Math.random() * 5000) + GMAIL_LIMITS.MIN_DELAY;
        await new Promise((resolve) => setTimeout(resolve, randomDelay));
      } catch (err) {
        results.failed++;
        results.errors.push({ to, message: err.message });
        console.error("Failed to send to", to, ":", err.message);
        // Still update progress bar on failure
        updateProgressBar(i + 1, recipients.length, results.sent);
      }
    }

    // Send final result
    res.write(JSON.stringify({ type: "complete", ...results }) + "\n");
    res.end();
    
    // Save successful emails asynchronously
    if (results.successfulRecipients && results.successfulRecipients.length > 0) {
      saveSentEmails(results.successfulRecipients);
    }

  } catch (err) {
    console.error("Send error:", err.message);
    res.write(JSON.stringify({ type: "error", error: err.message }) + "\n");
    res.end();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`Server listening on http://localhost:${PORT}`)
);
