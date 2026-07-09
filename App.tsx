import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Save, 
  BookOpen, 
  CheckCircle, 
  Download, 
  FileText, 
  ChevronRight, 
  Clock, 
  Layers, 
  HelpCircle, 
  User, 
  AlertCircle,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  FolderOpen
} from 'lucide-react';

// Declare custom properties on window for clean TS compilation
declare global {
  interface Window {
    AIAgentSidebar?: {
      open: () => void;
      close: () => void;
      toggle: () => void;
      isOpen: () => boolean;
      sendMessage: (text: string) => void;
      appendMessage: (sender: string, text: string, isMarkdown?: boolean, attachments?: any[]) => string;
      updateMessage: (id: string, text: string) => void;
      setStatus: (status: string) => void;
      showToast: (msg: string, type?: string) => void;
      resetChat: () => void;
    };
  }
}

interface Chapter {
  id: string;
  title: string;
  status: 'complete' | 'editing' | 'empty';
  words: number;
}

export default function App() {
  const [activeChapter, setActiveChapter] = useState<string>('bab1');
  const [saveStatus, setSaveStatus] = useState<string>('Tersimpan di Cloud');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [editorText, setEditorText] = useState<string>(
    `BAB I PENDAHULUAN\n\n1.1 Latar Belakang Pelaksanaan PKL\nPraktik Kerja Lapangan (PKL) merupakan salah satu bentuk implementasi secara sistematis dan sinkron antara program pendidikan di sekolah dengan program penguasaan keahlian yang diperoleh melalui kegiatan kerja secara langsung di dunia kerja untuk mencapai tingkat keahlian profesional tertentu.\n\nPenulis melaksanakan PKL di perusahaan teknologi ini dikarenakan perkembangan teknologi informasi yang sangat pesat serta kebutuhan industri terhadap tenaga kerja terampil di bidang rekayasa perangkat lunak.\n\n1.2 Tujuan PKL\nPenulisan laporan ini bertujuan untuk menjabarkan hasil observasi dan kontribusi kerja praktis penulis selama melakukan perbaikan sistem internal dan optimalisasi infrastruktur di instansi terkait.`
  );

  const chapters: Chapter[] = [
    { id: 'bab1', title: 'BAB I — PENDAHULUAN', status: 'editing', words: 142 },
    { id: 'bab2', title: 'BAB II — TINJAUAN UMUM PERUSAHAAN', status: 'complete', words: 420 },
    { id: 'bab3', title: 'BAB III — PELAKSANAAN PRAKTIK', status: 'empty', words: 0 },
    { id: 'bab4', title: 'BAB IV — HASIL DAN ANALISIS', status: 'empty', words: 0 },
    { id: 'bab5', title: 'BAB V — PENUTUP & KESIMPULAN', status: 'empty', words: 0 },
  ];

  // Auto-Save Simulator Effect
  useEffect(() => {
    const interval = setInterval(() => {
      setIsSaving(true);
      setSaveStatus('Menyimpan otomatis...');
      setTimeout(() => {
        setIsSaving(false);
        setSaveStatus('Tersimpan otomatis');
      }, 800);
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  // Synchronize state variables to window for AI Sidebar context
  useEffect(() => {
    (window as any).activeChapter = activeChapter;
  }, [activeChapter]);

  useEffect(() => {
    (window as any).editorText = editorText;
  }, [editorText]);

  // Helper to open sidebar with a custom prompt
  const askNara = (promptText: string) => {
    if (window.AIAgentSidebar) {
      window.AIAgentSidebar.open();
      window.AIAgentSidebar.sendMessage(promptText);
      window.AIAgentSidebar.showToast('Menghubungkan ke Nara...');
    } else {
      console.warn('AI Agent Sidebar API not found.');
    }
  };

  const handleManualSave = () => {
    setIsSaving(true);
    setSaveStatus('Sedang menyimpan...');
    setTimeout(() => {
      setIsSaving(false);
      setSaveStatus('Berhasil disimpan');
      if (window.AIAgentSidebar) {
        window.AIAgentSidebar.showToast('Draft laporan berhasil disimpan!', 'success');
      }
    }, 600);
  };

  const handleExportPDF = () => {
    if (window.AIAgentSidebar) {
      window.AIAgentSidebar.showToast('Draft PDF sedang di-generate oleh sistem...', 'info');
      setTimeout(() => {
        window.AIAgentSidebar?.showToast('PDF berhasil diunduh!', 'success');
      }, 1500);
    }
  };

  return (
    <div id="ai-agent-main" className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col">
      {/* Top Professional Navbar */}
      <header className="bg-white border-b border-slate-200 h-[70px] px-6 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 tracking-tight">PKL-Workspace Pro</h1>
            <p className="text-xs text-slate-500">Sistem Penyusunan Laporan PKL Mandiri</p>
          </div>
        </div>

        {/* Middle Toolbar & Auto save */}
        <div className="hidden md:flex items-center gap-4">
          <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
            <Clock className="w-4 h-4 text-slate-500" />
            <span className="text-xs text-slate-600 font-medium">Batas Pengumpulan: <strong>30 Juli 2026</strong></span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className={`w-2 h-2 rounded-full ${isSaving ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}></span>
            <span>{saveStatus}</span>
          </div>
        </div>

        {/* Right Actions & Profile */}
        <div className="flex items-center gap-3">
          <button 
            onClick={handleManualSave}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 active:bg-slate-100 transition shadow-xs cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            Simpan Draft
          </button>
          
          <button 
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition shadow-md shadow-indigo-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>

          <div className="w-px h-6 bg-slate-200 mx-1"></div>

          {/* User profile bubble */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 font-bold text-sm">
              LA
            </div>
            <div className="hidden lg:block text-left">
              <p className="text-xs font-bold text-slate-800 m-0 leading-tight">Lukman Akbar</p>
              <p className="text-[10px] text-slate-400 m-0">Siswa Magang IT</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Workspace Layout */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Side: Sistematika Penulisan & Knowledge Manager */}
        <aside className="w-full lg:w-72 bg-white border-r border-slate-200 flex flex-col p-4 shrink-0 gap-5">
          {/* Section: Sistematika Laporan */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sistematika Laporan</h2>
              <span className="text-[10px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded-full font-bold">40% Selesai</span>
            </div>
            
            <nav className="flex flex-col gap-1">
              {chapters.map((ch) => {
                const isActive = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    onClick={() => setActiveChapter(ch.id)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-medium transition text-left cursor-pointer ${
                      isActive 
                        ? 'bg-indigo-50/70 text-indigo-700 border-l-2 border-indigo-600' 
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-truncate">
                      <FileText className={`w-3.5 h-3.5 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                      <span className="text-truncate">{ch.title}</span>
                    </div>
                    {ch.status === 'complete' && <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
                    {ch.status === 'editing' && <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0 ml-2 animate-pulse"></span>}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="h-px bg-slate-100"></div>

          {/* Section: Wizard Helper Stage */}
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="flex items-center gap-1.5 text-indigo-600 font-bold text-xs mb-2">
              <Layers className="w-3.5 h-3.5" />
              <span>Saran Tahapan (Wizard)</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed mb-3">
              Tahap Anda saat ini adalah menyusun bab landasan pendahuluan sebelum masuk bab teknis.
            </p>
            <button 
              onClick={() => askNara("Bimbing saya menyelesaikan Tahap 1 Pendahuluan Laporan PKL")}
              className="w-full flex items-center justify-center gap-1 text-[11px] font-bold text-indigo-600 bg-white hover:bg-indigo-50 border border-indigo-200 py-1.5 rounded-lg transition cursor-pointer shadow-2xs"
            >
              <span>Mulai Bimbingan Wizard</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          {/* Section: Knowledge Manager */}
          <div>
            <div className="flex items-center justify-between mb-2.5 px-1">
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">File & Referensi</h2>
              <button 
                onClick={() => askNara("Tolong bantu cari referensi yang relevan dengan PKL IT Support")}
                className="text-[11px] text-indigo-600 font-semibold flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Tambah
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-medium text-truncate" style={{ maxWidth: '140px' }}>Logbook_PKL_Juli.xlsx</span>
                </div>
                <span className="text-[9px] text-slate-400">Excel</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center gap-2 text-slate-600">
                  <FileText className="w-3.5 h-3.5 text-indigo-500" />
                  <span className="font-medium text-truncate" style={{ maxWidth: '140px' }}>Pedoman_PKL_Resmi.pdf</span>
                </div>
                <span className="text-[9px] text-slate-400">PDF</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Center Panel: Full Rich Document Editor */}
        <main className="flex-1 bg-slate-50/50 p-6 flex flex-col overflow-y-auto">
          {/* Editor Container Card */}
          <div className="bg-white rounded-2xl border border-slate-200/85 shadow-lg shadow-indigo-950/5 max-w-4xl w-full mx-auto flex-1 flex flex-col hover:shadow-xl hover:shadow-indigo-950/8 transition-all duration-300">
            {/* Editor Toolbar Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50 rounded-t-2xl">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-bold text-slate-800">Draft Editor — BAB I Pendahuluan</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">Total Kata: <strong>142</strong></span>
                <span className="w-px h-4 bg-slate-200"></span>
                <button 
                  onClick={() => askNara(`Tolong periksa dan rapikan draf paragraf berikut:\n\n"${editorText}"`)}
                  className="flex items-center gap-1 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg border border-indigo-100 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Nara Auto-Correction
                </button>
              </div>
            </div>

            {/* Editor Textarea Sheet */}
            <div className="flex-1 p-6 flex flex-col">
              <textarea
                value={editorText}
                onChange={(e) => setEditorText(e.target.value)}
                className="w-full flex-1 resize-none border-0 p-0 text-sm font-normal text-slate-700 focus:ring-0 leading-relaxed outline-none"
                placeholder="Mulai ketik draf laporan PKL Anda di sini..."
              />
            </div>

            {/* Quick Helper Floating Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50/30 flex flex-wrap gap-2 justify-between items-center rounded-b-2xl">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <span>Tata bahasa informal terdeteksi di draf Anda.</span>
              </div>
              
              <div className="flex gap-2">
                <button 
                  onClick={() => askNara("Bagaimana cara menulis Latar Belakang Laporan PKL yang benar?")}
                  className="text-xs bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition font-medium cursor-pointer"
                >
                  Panduan Latar Belakang
                </button>
                <button 
                  onClick={() => askNara("Bantu saya menulis rumusan Tujuan Laporan PKL yang profesional")}
                  className="text-xs bg-indigo-600 text-white hover:bg-indigo-700 px-3 py-1.5 rounded-lg transition font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Buat Rumusan Tujuan
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* Right Side: Quick Action Panel & Nara integration triggers */}
        <aside className="w-full lg:w-64 bg-white border-l border-slate-200 p-4 shrink-0 flex flex-col gap-5">
          {/* Quick Actions Title */}
          <div>
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Panduan & Bantuan Cepat</h2>
            <div className="flex flex-col gap-2">
              <button 
                onClick={() => askNara("Buatkan draf logbook kegiatan harian IT Support PKL")}
                className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/20 text-xs font-medium transition flex items-start gap-2.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800 m-0">Logbook Kegiatan</p>
                  <p className="text-[10px] text-slate-400 m-0 mt-0.5">Draf otomatis aktivitas harian PKL</p>
                </div>
              </button>

              <button 
                onClick={() => askNara("Tolong beri saya ide inovasi atau kesimpulan laporan PKL bidang IT")}
                className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/20 text-xs font-medium transition flex items-start gap-2.5 cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800 m-0">Ide Penutup & Kesimpulan</p>
                  <p className="text-[10px] text-slate-400 m-0 mt-0.5">Rangkuman hasil pekerjaan PKL</p>
                </div>
              </button>

              <button 
                onClick={() => askNara("Bagaimana aturan penomoran gambar dan tabel di laporan PKL?")}
                className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/20 text-xs font-medium transition flex items-start gap-2.5 cursor-pointer"
              >
                <Layers className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800 m-0">Format Gambar & Tabel</p>
                  <p className="text-[10px] text-slate-400 m-0 mt-0.5">Aturan penulisan ilustrasi resmi</p>
                </div>
              </button>
            </div>
          </div>

          <div className="h-px bg-slate-100"></div>

          {/* Assistant Info Banner */}
          <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl p-4 border border-indigo-100/60 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white text-xs font-bold shadow-md shadow-indigo-100">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold text-slate-800">Kenalan dengan Nara</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Nara adalah asisten bimbingan laporan PKL cerdas Anda. Nara siap mengecek tata bahasa formal, merapikan sistematika, dan membuat ringkasan.
              </p>
            </div>
            
            <button 
              onClick={() => {
                if (window.AIAgentSidebar) window.AIAgentSidebar.open();
              }}
              className="mt-4 w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs py-2 rounded-lg transition shadow-md shadow-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-amber-300 animate-pulse" />
              Tanya Nara Sekarang
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
