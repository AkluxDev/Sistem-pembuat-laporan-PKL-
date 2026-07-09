// server.ts
import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

// Load environment variables
dotenv.config();

const PORT = 3000;
const app = express();

app.use(express.json());

// Initialize server-side Gemini SDK Client with telemetric headers
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in environment variables. Please check Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// --------------------------------------------------
// Production-Ready Backend API Routes for AI Sidebar
// --------------------------------------------------

// 1. Health Status endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "PKL AI Nara Assistant Backend"
  });
});

// 2. Main Chat Integration Endpoint
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { prompt, activeChapter, editorText } = req.body;

    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required." });
    }

    // Lazy load the Gemini client safely
    const ai = getGeminiClient();

    // Construct robust context-guided system instruction
    const systemInstruction = `
You are NARA, the official elite AI PKL (Praktik Kerja Lapangan) Specialist and report writing advisor.
Your primary directive is to guide students in Indonesia through formulating, structuring, writing, and refining their official PKL internship reports.

### Operational Guidelines:
1. Academic Indonesian Tone: Always use formal, academic, and structured Indonesian (sesuai EYD V / PUEBI).
2. Self-Reference: Always refer to yourself as "Nara" (or "Saya") and refer to the user as "Penulis", "Siswa", or "Anda". Never use informal slangs.
3. Scientific Prose: Convert casual, descriptive log summaries into highly scientific academic steps.
4. Active context: The user is currently working on: ${activeChapter || "General chapter"}.
${editorText ? `Current editor content text for context:\n"""\n${editorText.substring(0, 1500)}\n"""` : ""}
    `;

    // Query the Gemini 3.5 Flash model
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const responseText = response.text || "Nara tidak dapat menghasilkan tanggapan. Silakan coba memfrasa ulang pertanyaan Anda.";

    // Generate heuristics thinking steps for Nara's visual steps log
    const promptLower = prompt.toLowerCase();
    let thinkingSteps = "Mengevaluasi parameter Laporan PKL...\n- Menyusun draf respon akademis...";
    if (promptLower.includes("kerangka") || promptLower.includes("bab")) {
      thinkingSteps = "Menganalisis draf Bab Laporan...\n- Menyelaraskan struktur akademik PKL...\n- Memperbaiki tata letak sub-bab...";
    } else if (promptLower.includes("bahasa") || promptLower.includes("rapikan") || promptLower.includes("typo")) {
      thinkingSteps = "Mendeteksi elemen tata bahasa informal...\n- Melakukan penyesuaian kalimat pasif ilmiah...\n- Memvalidasi PUEBI...";
    }

    return res.json({
      success: true,
      data: {
        response: responseText,
        thinkingSteps,
      },
    });

  } catch (error: any) {
    console.error("AI API Error:", error);
    return res.status(500).json({
      success: false,
      error: {
        message: error.message || "Terjadi kesalahan internal pada layanan AI Nara.",
      },
    });
  }
});

// --------------------------------------------------
// Vite Dev Server Middleware & Static Routing
// --------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Development Mode - Mount Vite dev server
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "custom",
    });
    app.use(vite.middlewares);

    // Serve index.html with Vite transformation for all non-API routes
    app.get("*", async (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        return next();
      }
      try {
        const url = req.originalUrl;
        const fs = await import("fs");
        let template = fs.readFileSync(path.resolve(process.cwd(), "templates/index.html"), "utf-8");
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    // Production Mode - Serve static compiled asset directory
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening at http://localhost:${PORT}`);
  });
}

startServer();
