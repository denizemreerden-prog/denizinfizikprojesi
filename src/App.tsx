
import React, { PointerEvent, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BatteryCharging,
  BookOpen,
  CheckCircle2,
  Gauge,
  HelpCircle,
  Magnet,
  Move,
  Paperclip,
  RotateCcw,
  FileText,
  ShieldCheck,
  Settings2,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";

type PartId = "battery" | "leftClip" | "rightClip" | "coil" | "magnet" | "pusher";
type Mode = "build" | "magnet" | "learn" | "quiz";

type Part = {
  id: PartId;
  x: number;
  y: number;
  placed: boolean;
};

type Drag =
  | { id: PartId; source: "tray" }
  | { id: PartId; source: "bench"; dx: number; dy: number }
  | null;

type Zone = {
  id: PartId;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
};

type QuizLevel = "Kolay" | "Orta" | "Zor";
type QuizTopic = "Temel" | "Alan ve Tork" | "Hesaplama" | "Arıza" | "Güvenlik";

type Quiz = {
  level: QuizLevel;
  topic: QuizTopic | string;
  q: string;
  a: string[];
  correct: number;
  exp: string;
  trap?: string;
  visual?: string;
};

type ErrorScenarioId = "farMagnet" | "unstrippedWire" | "weakClip" | "unbalancedCoil";

type ErrorScenario = {
  id: ErrorScenarioId;
  title: string;
  visibleProblem: string;
  correctFix: string;
  explanation: string;
};

const errorScenarios: ErrorScenario[] = [
  {
    id: "farMagnet",
    title: "Mıknatıs Çok Uzak",
    visibleProblem: "Bobinin bulunduğu bölgedeki manyetik alan çok zayıf. Tork düşük, RPM neredeyse yok.",
    correctFix: "Mıknatısı bobinin altına yaklaştır.",
    explanation: "Mıknatıs uzaklaşınca bobinin bulunduğu bölgedeki etkili manyetik alan azalır. B azalınca maksimum tork da azalır.",
  },
  {
    id: "unstrippedWire",
    title: "Tel Soyulmamış",
    visibleProblem: "Bobin ataçlara değiyor ama emaye kaplama akımı engelliyor.",
    correctFix: "Sol ucu tam, sağ ucu yarım soy.",
    explanation: "Bakır telin üzerindeki yalıtkan kaplama kazınmazsa elektriksel temas oluşmaz. Bir ucun yarım soyulması basit komütatör etkisi oluşturur.",
  },
  {
    id: "weakClip",
    title: "Ataç Teması Zayıf",
    visibleProblem: "Pil var ama akım kararsız. Bobin bazen hareket ediyor, bazen duruyor.",
    correctFix: "Ataç-pil temasını güçlendir.",
    explanation: "Ataç hem mekanik yatak hem elektriksel kontak görevi görür. Temas zayıfsa devre direnci artar ve akım düşer.",
  },
  {
    id: "unbalancedCoil",
    title: "Bobin Dengesiz",
    visibleProblem: "Bobin titreşiyor, sürtünüyor ve düzenli hızlanamıyor.",
    correctFix: "Bobini daha dengeli hale getir.",
    explanation: "Bobin ağırlık merkezi bozuksa mekanik sürtünme ve titreşim artar. Bu da RPM değerini düşürür.",
  },
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const zones: Zone[] = [
  { id: "battery", x: 420, y: 430, w: 310, h: 86, title: "AA pil buraya" },
  { id: "leftClip", x: 235, y: 348, w: 110, h: 110, title: "sol ataç yatağı" },
  { id: "rightClip", x: 605, y: 348, w: 110, h: 110, title: "sağ ataç yatağı" },
  { id: "coil", x: 420, y: 236, w: 190, h: 190, title: "bakır tel bobin" },
  { id: "magnet", x: 420, y: 335, w: 160, h: 92, title: "mıknatıs bobinin altına" },
];

const partNames: Record<PartId, string> = {
  battery: "AA Pil",
  leftClip: "Sol Ataç",
  rightClip: "Sağ Ataç",
  coil: "Bakır Tel Bobin",
  magnet: "Mıknatıs",
  pusher: "İlk Hareket Çubuğu",
};

const initialParts: Part[] = [
  { id: "battery", x: 80, y: 110, placed: false },
  { id: "leftClip", x: 80, y: 210, placed: false },
  { id: "rightClip", x: 80, y: 310, placed: false },
  { id: "coil", x: 80, y: 410, placed: false },
  { id: "magnet", x: 80, y: 510, placed: false },
  { id: "pusher", x: 135, y: 500, placed: true },
];

const seedQuiz: Quiz[] = [
  {
    level: "Kolay",
    topic: "Temel",
    q: "Basit elektrik motorunda pilin görevi nedir?",
    a: ["Akım için potansiyel fark sağlamak", "Bobini soğutmak", "Mıknatısı yok etmek", "Ataçı kesmek"],
    correct: 0,
    exp: "Pil, devreden akım geçmesini sağlayan potansiyel farkı oluşturur.",
  },
  {
    level: "Kolay",
    topic: "Temel",
    q: "Ataçlar neden kullanılır?",
    a: ["Süs için", "Bobini taşımak ve elektriksel temas sağlamak için", "Pili büyütmek için", "Mıknatısı eritmek için"],
    correct: 1,
    exp: "Ataçlar hem mekanik yatak hem de pil uçlarıyla temas noktasıdır.",
  },
  {
    level: "Kolay",
    topic: "Temel",
    q: "Mıknatıs bobine çok uzaksa ne olur?",
    a: ["Motor daha hızlı döner", "Manyetik etki azalır", "Pil voltajı artar", "Direnç sıfırlanır"],
    correct: 1,
    exp: "Mıknatıs uzaklaşınca bobinin hissettiği manyetik alan azalır.",
  },
  {
    level: "Kolay",
    topic: "Temel",
    q: "Bir tel ucunun yarım soyulması ne işe yarar?",
    a: ["Basit komütatör etkisi yapar", "Pili şarj eder", "Ataçı büyütür", "Mıknatısı ters çevirir"],
    correct: 0,
    exp: "Yarım soyulmuş uç akımın doğru zamanda kesilip verilmesini sağlar.",
  },
  {
    level: "Orta",
    topic: "Hesaplama",
    q: "V = 1.5 V ve R = 3 Ω ise devreden geçen akım kaç amperdir?",
    a: ["0.2 A", "0.5 A", "2 A", "4.5 A"],
    correct: 1,
    exp: "Ohm yasası: I = V / R = 1.5 / 3 = 0.5 A.",
  },
  {
    level: "Orta",
    topic: "Hesaplama",
    q: "Akım 0.8 A, direnç 2 Ω ise ısıya dönüşen güç yaklaşık kaç wattır?",
    a: ["0.32 W", "1.28 W", "2.8 W", "4 W"],
    correct: 1,
    exp: "P = I²R = 0.8² × 2 = 0.64 × 2 = 1.28 W.",
  },
  {
    level: "Orta",
    topic: "Hesaplama",
    q: "Maksimum tork ilişkisi τₘₐₓ ≈ N·I·A·B ise sarım sayısı iki katına çıkarsa ideal durumda tork nasıl değişir?",
    a: ["Yarıya iner", "Değişmez", "Yaklaşık iki katına çıkar", "Sıfır olur"],
    correct: 2,
    exp: "Diğer değişkenler sabitse tork sarım sayısıyla doğru orantılıdır.",
  },
  {
    level: "Orta",
    topic: "Hesaplama",
    q: "Bobin çapı artarsa bobin alanı nasıl etkilenir?",
    a: ["Artar", "Azalır", "Sıfır olur", "Dirence dönüşür"],
    correct: 0,
    exp: "Bobin alanı A = πr² ile hesaplanır. Yarıçap büyürse alan artar.",
  },
  {
    level: "Zor",
    topic: "Arıza",
    q: "Görselde bobin dönmüyor: pil bağlı, ataçlar yerinde, mıknatıs yakın; fakat tel uçları kaplı görünüyor. En olası hata nedir?",
    a: ["Mıknatıs çok güçlü", "Tel uçları soyulmamış", "Pil fazla parlak", "Bobin alanı çok büyük"],
    correct: 1,
    exp: "Emaye kaplama kazınmazsa elektriksel temas oluşmaz ve akım geçmez.",
    visual: "wire",
  },
  {
    level: "Zor",
    topic: "Arıza",
    q: "Görselde bobin titreşiyor ama hızlanmıyor. Bobin yamuk ve ağırlık merkezi bozuk. En doğru çözüm nedir?",
    a: ["Mıknatısı uzaklaştırmak", "Bobini daha dengeli sarmak", "Direnci sonsuz yapmak", "Pili çıkarmak"],
    correct: 1,
    exp: "Dengesiz bobin mekanik titreşim ve sürtünme üretir. Denge iyileştirilmelidir.",
    visual: "coil",
  },
  {
    level: "Zor",
    topic: "Arıza",
    q: "Yazılı soru: N=30, I=0.5 A, A=0.004 m², B=0.08 T ise yaklaşık tork kaç N·m olur?",
    a: ["0.0048 N·m", "0.048 N·m", "0.48 N·m", "4.8 N·m"],
    correct: 0,
    exp: "τₘₐₓ ≈ N·I·A·B = 30 × 0.5 × 0.004 × 0.08 = 0.0048 N·m.",
    visual: "formula",
  },
];

function buildQuestionBank(): Quiz[] {
  const topics: QuizTopic[] = ["Temel", "Alan ve Tork", "Hesaplama", "Arıza", "Güvenlik"];
  const bank: Quiz[] = [...seedQuiz];

  const addUnique = (item: Quiz) => {
    bank.push({ ...item, q: item.q.trim() });
  };

  for (let i = 0; bank.filter((q) => q.level === "Kolay").length < 300; i += 1) {
    const topic = topics[i % topics.length];
    const turns = 18 + (i % 18);
    const voltage = [1.5, 3, 4.5, 6][i % 4];
    const promptNo = i + 1;
    const variants: Quiz[] = [
      {
        level: "Kolay", topic: "Temel",
        q: `Kolay-${promptNo}: Basit motorda ${turns} sarımlı bobinin dönmesini başlatan temel etki hangisidir?`,
        a: ["Akım taşıyan bobinin manyetik alan içinde kuvvet görmesi", "Pilin ağırlığının bobini itmesi", "Ataçların mıknatısa dönüşmesi", "Telin rengi"],
        correct: 0,
        exp: "Akım taşıyan iletken, manyetik alan içinde manyetik kuvvet görür; bobinde bu kuvvet çifti tork oluşturur.",
      },
      {
        level: "Kolay", topic: "Alan ve Tork",
        q: `Kolay-${promptNo}: Mıknatıs bobinden uzaklaştırılırsa beklenen fiziksel sonuç nedir?`,
        a: ["Manyetik alan etkisi azalır ve dönüş zorlaşır", "Bobin sonsuz hızlanır", "Pil gerilimi kendiliğinden artar", "Direnç sıfır olur"],
        correct: 0,
        exp: "Mıknatıs uzaklaştıkça bobin bölgesindeki etkili B alanı azalır; tork da azalır.",
      },
      {
        level: "Kolay", topic: "Güvenlik",
        q: `Kolay-${promptNo}: ${voltage} V pil ile yapılan deneyde tel çok ısınırsa ne yapılmalıdır?`,
        a: ["Devre kısa süreli çalıştırılıp pil çıkarılmalıdır", "Tel çıplak elle daha sıkı tutulmalıdır", "Pilin iki ucu doğrudan bağlanmalıdır", "Mıknatıs suya atılmalıdır"],
        correct: 0,
        exp: "Basit motor kısa devreye yakın çalışabilir. Isınma olursa devre hemen kesilmelidir.",
      },
      {
        level: "Kolay", topic: "Arıza",
        q: `Kolay-${promptNo}: Bobin hiç dönmüyorsa ilk kontrol edilmesi gerekenlerden biri hangisidir?`,
        a: ["Tel uçlarında yalıtkan kaplama kalıp kalmadığı", "Mıknatısın rengi", "Ataçların marka etiketi", "Pilin üzerindeki yazı fontu"],
        correct: 0,
        exp: "Emaye kaplama akımı engeller. Uçlar doğru şekilde soyulmazsa devre tamamlanmaz.",
      },
      {
        level: "Kolay", topic: "Hesaplama",
        q: `Kolay-${promptNo}: Direnç sabitken pil gerilimi artırılırsa Ohm yasasına göre akım nasıl değişir?`,
        a: ["Artar", "Azalır", "Her zaman sıfır olur", "Manyetik alanla ilgisiz olduğu için yok olur"],
        correct: 0,
        exp: "Ohm yasasına göre I = V/R. R sabitse V artınca I artar.",
      },
    ];
    addUnique(variants[i % variants.length]);
  }

  for (let i = 0; bank.filter((q) => q.level === "Orta").length < 300; i += 1) {
    const topic = topics[i % topics.length];
    const v = [1.5, 3, 4.5, 6][i % 4];
    const r = [1.5, 2, 3, 4, 6][i % 5];
    const current = +(v / r).toFixed(2);
    const turns = 20 + (i % 35);
    const promptNo = i + 1;
    const variants: Quiz[] = [
      {
        level: "Orta", topic: "Hesaplama",
        q: `Orta-${promptNo}: V=${v} V ve R=${r} Ω ise yaklaşık akım kaç A olur?`,
        a: [`${current} A`, `${+(current * 2).toFixed(2)} A`, `${+(current / 2).toFixed(2)} A`, `${+(v * r).toFixed(2)} A`],
        correct: 0,
        exp: `Ohm yasası kullanılır: I = V/R = ${v}/${r} ≈ ${current} A.`,
      },
      {
        level: "Orta", topic: "Alan ve Tork",
        q: `Orta-${promptNo}: ${turns} sarımlı bobinde sarım sayısı artırılırsa ideal maksimum tork nasıl etkilenir?`,
        a: ["Yaklaşık doğru orantılı artar", "Kesinlikle sıfırlanır", "Akım yönünden bağımsız olarak azalır", "Bobin alanı her zaman yok olur"],
        correct: 0,
        exp: "τₘₐₓ ≈ N·I·A·B olduğundan N artarsa diğerleri sabitken tork artar.",
      },
      {
        level: "Orta", topic: "Arıza",
        q: `Orta-${promptNo}: Motor bazen dönüp bazen duruyorsa en olası temas problemi hangisidir?`,
        a: ["Ataç-pil veya ataç-bobin temasının kararsız olması", "Mıknatısın güney kutbunun yok olması", "Pilin kütlesinin azalması", "Bobinin ışık üretmemesi"],
        correct: 0,
        exp: "Kararsız elektriksel temas akımı kesintili hale getirir; motor düzenli tork üretemez.",
      },
      {
        level: "Orta", topic: "Güvenlik",
        q: `Orta-${promptNo}: Basit motor deneyinde pil neden uzun süre kısa devreye yakın bırakılmamalıdır?`,
        a: ["Tel ve pil ısınabilir", "Mıknatıs kesinlikle patlar", "Ataçlar buharlaşır", "Bobin yerçekimini yok eder"],
        correct: 0,
        exp: "Düşük direnç yüksek akım oluşturabilir. Bu da Joule ısınmasına neden olur.",
      },
      {
        level: "Orta", topic: "Temel",
        q: `Orta-${promptNo}: Bobinin bir ucunun yarım soyulması hangi işlevi taklit eder?`,
        a: ["Basit komütatör", "Transformatör çekirdeği", "Sigorta kutusu", "Voltmetre"],
        correct: 0,
        exp: "Yarım soyma, akımın bobinin belirli konumlarında kesilip verilmesini sağlar.",
      },
    ];
    addUnique(variants[i % variants.length]);
  }

  for (let i = 0; bank.filter((q) => q.level === "Zor").length < 300; i += 1) {
    const topic = topics[i % topics.length];
    const n = 20 + (i % 41);
    const current = [0.3, 0.4, 0.5, 0.6, 0.75][i % 5];
    const area = [0.002, 0.003, 0.004, 0.005][i % 4];
    const b = [0.04, 0.06, 0.08, 0.1][i % 4];
    const torque = +(n * current * area * b).toFixed(5);
    const promptNo = i + 1;
    const variants: Quiz[] = [
      {
        level: "Zor", topic: "Hesaplama",
        q: `Zor-${promptNo}: N=${n}, I=${current} A, A=${area} m², B=${b} T ise τₘₐₓ yaklaşık kaç N·m olur?`,
        a: [`${torque} N·m`, `${+(torque * 10).toFixed(5)} N·m`, `${+(torque / 10).toFixed(5)} N·m`, `${+(n + current + area + b).toFixed(2)} N·m`],
        correct: 0,
        exp: `τₘₐₓ ≈ N·I·A·B = ${n}×${current}×${area}×${b} ≈ ${torque} N·m.`,
        visual: "formula",
      },
      {
        level: "Zor", topic: "Alan ve Tork",
        q: `Zor-${promptNo}: Pil bağlantısı aynı kalırken N ve S kutupları yer değiştirirse ne beklenir?`,
        a: ["Manyetik alan yönü ve tork yönü tersine dönebilir", "Akım mutlaka sıfır olur", "Bobin alanı iki katına çıkar", "Pil gerilimi negatif olmak zorundadır"],
        correct: 0,
        exp: "Dış alanda çizgiler N’den S’ye gösterilir. Kutuplar yer değiştirirse B yönü değişir ve tork yönü de terslenebilir.",
        trap: "Sadece mıknatısları çevirmek akımı değiştirmez; değişen esas büyüklük manyetik alan yönüdür.",
      },
      {
        level: "Zor", topic: "Arıza",
        q: `Zor-${promptNo}: Akım var, mıknatıs yakın, fakat bobin bir konumda takılı kalıyor. En güçlü açıklama nedir?`,
        a: ["Akım zamanlaması/komütatör etkisi veya mekanik denge yetersizdir", "Manyetik alan çizgileri yoktur", "Pil kutupları fiziksel olarak kaybolmuştur", "Direnç her zaman sonsuzdur"],
        correct: 0,
        exp: "Basit motorda yarım soyma ve dengeli bobin kritiktir. Aksi halde bobin ölü noktada kalabilir.",
        visual: "coil",
      },
      {
        level: "Zor", topic: "Güvenlik",
        q: `Zor-${promptNo}: Telin direnci çok düşükse hangi risk artar?`,
        a: ["Yüksek akım ve ısınma", "Manyetik alanın ışığa dönüşmesi", "Ataçların elektriği yok etmesi", "Torkun birimsiz hale gelmesi"],
        correct: 0,
        exp: "I = V/R olduğundan R küçüldükçe akım artabilir. P=I²R ısınmayı açıklar.",
      },
      {
        level: "Zor", topic: "Temel",
        q: `Zor-${promptNo}: Bu simülasyonda RPM değeri neden gerçek laboratuvar ölçümü gibi sunulmamalıdır?`,
        a: ["Çünkü sürtünme, temas ve hava direnci idealleştirilmiş yaklaşık değerlerle modellenir", "Çünkü RPM fiziksel bir kavram değildir", "Çünkü pilin gerilimi ölçülemez", "Çünkü mıknatıslar alan oluşturmaz"],
        correct: 0,
        exp: "Eğitim simülasyonları ideal koşullarla yaklaşık sonuç verir; gerçek ölçüm için sensör veya deneysel ölçüm gerekir.",
      },
    ];
    addUnique(variants[i % variants.length]);
  }

  return bank;
}

const quiz: Quiz[] = buildQuestionBank();

function playSound(type: "click" | "drop" | "ok" | "bad" | "motor" | "spark", enabled: boolean, intensity = 1) {
  if (!enabled) return;
  const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const ctx = new AudioContextClass();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  const now = ctx.currentTime;

  if (type === "click") {
    osc.type = "square";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.07);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  if (type === "drop") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.12);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  if (type === "ok") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(660, now + 0.08);
    osc.frequency.setValueAtTime(880, now + 0.16);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  if (type === "bad") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.setValueAtTime(90, now + 0.12);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  if (type === "motor") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(72 + Math.min(intensity, 3) * 58, now);
    gain.gain.setValueAtTime(0.018 + Math.min(intensity, 2.5) * 0.018, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  if (type === "spark") {
    osc.type = "square";
    osc.frequency.setValueAtTime(900 + intensity * 260, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.055);
    gain.gain.setValueAtTime(0.03 + intensity * 0.015, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.start(now);
    osc.stop(now + 0.075);
  }
}

export default function App() {
  const benchRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<Mode>("build");
  const [sound, setSound] = useState(true);

  const magnetLabRef = useRef<HTMLDivElement | null>(null);
  const [magnetDrag, setMagnetDrag] = useState<{ id: "n" | "s"; dx: number; dy: number } | null>(null);
  const [magnetN, setMagnetN] = useState({ x: 170, y: 280 });
  const [magnetS, setMagnetS] = useState({ x: 670, y: 280 });
  const [sandboxVoltage, setSandboxVoltage] = useState(1.5);
  const [sandboxResistance, setSandboxResistance] = useState(2.2);
  const [sandboxTurns, setSandboxTurns] = useState(28);
  const [sandboxDiameter, setSandboxDiameter] = useState(7);
  const [sandboxB, setSandboxB] = useState(85);
  const [sandboxFriction, setSandboxFriction] = useState(18);

  const [parts, setParts] = useState<Part[]>(initialParts);
  const [drag, setDrag] = useState<Drag>(null);

  const [voltage, setVoltage] = useState(1.5);
  const [turns, setTurns] = useState(26);
  const [coilDiameter, setCoilDiameter] = useState(7);
  const [resistance, setResistance] = useState(2.4);
  const [magneticFlux, setMagneticFlux] = useState(80);
  const [clipContact, setClipContact] = useState(75);
  const [coilBalance, setCoilBalance] = useState(72);
  const [wirePrep, setWirePrep] = useState<"correct" | "bothFull" | "none">("none");
  const [leftEnd, setLeftEnd] = useState<"coated" | "full" | "half">("coated");
  const [rightEnd, setRightEnd] = useState<"coated" | "full" | "half">("coated");
  const [pushGiven, setPushGiven] = useState(false);
  const [pushMessage, setPushMessage] = useState("Sol alttaki ilk hareket çubuğunu bobine değdir.");

  const [quizIndex, setQuizIndex] = useState(0);
  const [quizPanel, setQuizPanel] = useState<"menu" | "questions" | "errors">("menu");
  const [testQuestions, setTestQuestions] = useState<Quiz[]>([]);
  const [answer, setAnswer] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizMaxScore, setQuizMaxScore] = useState(0);
  const [quizAnswered, setQuizAnswered] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizCount, setQuizCount] = useState(10);
  const [easyWeight, setEasyWeight] = useState(35);
  const [mediumWeight, setMediumWeight] = useState(40);
  const [hardWeight, setHardWeight] = useState(25);
  const [topicFilter, setTopicFilter] = useState<"Karışık" | "Temel" | "Alan ve Tork" | "Hesaplama" | "Arıza" | "Güvenlik">("Karışık");
  const [quizFinished, setQuizFinished] = useState(false);
  const [selectedError, setSelectedError] = useState<ErrorScenarioId>("farMagnet");
  const [chosenFix, setChosenFix] = useState<string | null>(null);

  const sandboxPhysics = useMemo(() => {
    const centerX = 420;
    const centerY = 260;

    const dN = Math.hypot(magnetN.x - centerX, magnetN.y - centerY);
    const dS = Math.hypot(magnetS.x - centerX, magnetS.y - centerY);
    const gap = Math.hypot(magnetN.x - magnetS.x, magnetN.y - magnetS.y);

    // Fiziksel yaklaşım: mıknatıs etkisi uzaklıkla doğrusal azalmaz; uzaklaşınca hızlı zayıflar.
    // Yakında yüksek RPM, orta uzaklıkta düşük RPM, çok uzakta ise statik sürtünmeyi yenemediği için durma hedeflenir.
    const averageDistance = (dN + dS) / 2;
    const bothCloseEnough = dN < 390 && dS < 390;
    const sameHeight = Math.abs(magnetN.y - magnetS.y) < 210;
    const coilBetweenPoles =
      centerX > Math.min(magnetN.x, magnetS.x) &&
      centerX < Math.max(magnetN.x, magnetS.x);

    const distanceEffect = 1 / (1 + Math.pow(averageDistance / 140, 3));

    const midpointX = (magnetN.x + magnetS.x) / 2;
    const midpointY = (magnetN.y + magnetS.y) / 2;
    const centered = clamp(1 - Math.hypot(midpointX - centerX, midpointY - centerY) / 360, 0, 1);
    const heightAlignment = clamp(1 - Math.abs(magnetN.y - magnetS.y) / 240, 0, 1);

    const motorCanSpin = bothCloseEnough && sameHeight && coilBetweenPoles;

    const geometry = motorCanSpin ? distanceEffect * centered * heightAlignment : 0;

    const bTeslaRaw = (sandboxB / 1000) * geometry;

    // Çok zayıf alan akım olsa bile bobini döndürmez; statik sürtünme ve temas kayıpları baskın olur.
    const bTesla = bTeslaRaw < 0.006 ? 0 : clamp(bTeslaRaw, 0, sandboxB / 1000);

    const current = sandboxVoltage / Math.max(0.25, sandboxResistance);
    const radius = (sandboxDiameter / 100) / 2;
    const area = Math.PI * radius * radius;

    // Dış manyetik alan yönü N kutbundan S kutbuna doğrudur.
    // Pil bağlantısı aynı kaldığında mıknatısların yeri terslenirse B yönü, tork işareti ve bobinin dönme yönü terslenmelidir.
    const fieldDirection = magnetN.x <= magnetS.x ? 1 : -1;
    const torqueMagnitude = Math.max(0, sandboxTurns * current * area * bTesla * (1 - sandboxFriction / 100));
    const signedTorque = torqueMagnitude * fieldDirection;

    const staticFrictionLoss = 180 + sandboxFriction * 7;
    const rpmMagnitude = bTesla <= 0 || !motorCanSpin
      ? 0
      : clamp(torqueMagnitude * 760000 - staticFrictionLoss, 0, 5600);
    const signedRpm = rpmMagnitude * fieldDirection;

    const heat = clamp(((current * current * sandboxResistance) / 14) * 100 + rpmMagnitude / 220, 0, 100);

    const forceBetweenMagnets = clamp((sandboxB / 1000) * (1 / Math.max(0.08, Math.pow(gap / 500, 2))) * 100, 0, 100);
    const fieldOpacity = bTesla <= 0 ? 0.12 : clamp(bTesla * 7, 0.18, 0.9);
    const fieldSpeed = rpmMagnitude <= 0 ? 2.6 : clamp(2.2 - rpmMagnitude / 3000, 0.35, 2.2);
    const fieldLabel = fieldDirection > 0 ? "N → S: soldan sağa" : "N → S: sağdan sola";
    const rotationLabel = rpmMagnitude <= 0 ? "Dönüş yok" : fieldDirection > 0 ? "Saat yönü" : "Saat yönünün tersi";

    const issue =
      !coilBetweenPoles ? "Bobin iki kutbun arasında değil" :
      !bothCloseEnough ? "Mıknatıslar bobine çok uzak" :
      !sameHeight ? "Mıknatıslar aynı hizada değil" :
      bTesla <= 0 ? "Manyetik alan yetersiz" :
      "Motor çalışabilir";

    return {
      bTesla,
      current,
      torque: signedTorque,
      torqueMagnitude,
      rpm: signedRpm,
      rpmMagnitude,
      heat,
      forceBetweenMagnets,
      fieldOpacity,
      fieldSpeed,
      fieldDirection,
      fieldLabel,
      rotationLabel,
      motorCanSpin,
      issue,
      averageDistance,
      distanceEffect,
      centered,
      heightAlignment,
    };
  }, [
    magnetN,
    magnetS,
    sandboxVoltage,
    sandboxResistance,
    sandboxTurns,
    sandboxDiameter,
    sandboxB,
    sandboxFriction,
  ]);

  const state = useMemo(() => {
    const get = (id: PartId) => parts.find((p) => p.id === id)!;
    const inZone = (id: PartId) => {
      const p = get(id);
      const z = zones.find((zone) => zone.id === id)!;
      return p.placed && Math.abs(p.x - z.x) <= z.w / 2 && Math.abs(p.y - z.y) <= z.h / 2;
    };

    const batteryOK = inZone("battery");
    const leftClipOK = inZone("leftClip");
    const rightClipOK = inZone("rightClip");
    const coilOK = inZone("coil");
    const magnetOK = inZone("magnet");
    const allOK = batteryOK && leftClipOK && rightClipOK && coilOK && magnetOK;

    const current = allOK
      ? (voltage / resistance) * (clipContact / 100) * (wirePrep === "correct" ? 1 : wirePrep === "bothFull" ? 0.42 : 0)
      : 0;

    const radius = (coilDiameter / 100) / 2;
    const area = Math.PI * radius * radius;
    const bTesla = allOK ? magneticFlux / 1000 : 0;
    const torque = turns * current * area * bTesla * (coilBalance / 100);
    const rpm = pushGiven ? clamp(torque * 180000 - (100 - coilBalance) * 8, 0, 3600) : 0;
    const heat = clamp(((current * current * resistance) / 8) * 100, 0, 100);

    const issues: string[] = [];
    if (!batteryOK) issues.push("AA pil doğru yuvada değil");
    if (!leftClipOK) issues.push("sol ataç pilin sol ucuna takılmadı");
    if (!rightClipOK) issues.push("sağ ataç pilin sağ ucuna takılmadı");
    if (!coilOK) issues.push("bakır tel bobin ataç yatağında değil");
    if (!magnetOK) issues.push("mıknatıs bobinin altında değil");
    if (wirePrep !== "correct") issues.push("bobini takmadan önce tel uçlarını hazırla");
    if (clipContact < 45) issues.push("ataç-pil teması zayıf");
    if (coilBalance < 40) issues.push("bobin dengesi zayıf");
    if (!pushGiven && allOK) issues.push("ilk hareket çubuğunu bobine değdir");

    const success = allOK && wirePrep === "correct" && clipContact >= 45 && coilBalance >= 40 && pushGiven && rpm > 120;

    return {
      batteryOK,
      leftClipOK,
      rightClipOK,
      coilOK,
      magnetOK,
      allOK,
      current,
      bTesla,
      torque,
      rpm,
      heat,
      success,
      issues,
    };
  }, [parts, voltage, turns, coilDiameter, resistance, magneticFlux, clipContact, coilBalance, wirePrep, pushGiven]);

  const filteredQuiz = testQuestions;
  const currentQuiz = filteredQuiz.length > 0 ? filteredQuiz[quizIndex % filteredQuiz.length] : quiz[0];
  const currentError = errorScenarios.find((item) => item.id === selectedError)!;

  const levelPoints = (level: QuizLevel) => (level === "Kolay" ? 1 : level === "Orta" ? 2 : 3);
  const levelLabel = (level: QuizLevel) => `${level} • ${levelPoints(level)} puan`;
  const quizPercent = quizMaxScore > 0 ? Math.round((quizScore / quizMaxScore) * 100) : 0;

  function resetQuizRun() {
    setQuizIndex(0);
    setAnswer(null);
    setQuizScore(0);
    setQuizMaxScore(0);
    setQuizAnswered(0);
    setQuizStreak(0);
    setQuizFinished(false);
    setTestQuestions([]);
  }

  function buildWeightedTest() {
    const allowed = quiz.filter((item) => topicFilter === "Karışık" || item.topic === topicFilter);
    const source = allowed.length > 0 ? allowed : quiz;
    const totalWeight = easyWeight + mediumWeight + hardWeight;
    const normalizedWeights: Record<QuizLevel, number> = totalWeight <= 0
      ? { Kolay: 1, Orta: 1, Zor: 1 }
      : { Kolay: easyWeight, Orta: mediumWeight, Zor: hardWeight };

    const byLevel: Record<QuizLevel, Quiz[]> = {
      Kolay: source.filter((item) => item.level === "Kolay"),
      Orta: source.filter((item) => item.level === "Orta"),
      Zor: source.filter((item) => item.level === "Zor"),
    };

    const pickLevel = () => {
      const availableLevels = (Object.keys(byLevel) as QuizLevel[]).filter((level) => byLevel[level].length > 0);
      const availableTotal = availableLevels.reduce((sum, level) => sum + Math.max(0, normalizedWeights[level]), 0);
      if (availableTotal <= 0) return availableLevels[Math.floor(Math.random() * availableLevels.length)];
      let roll = Math.random() * availableTotal;
      for (const level of availableLevels) {
        roll -= Math.max(0, normalizedWeights[level]);
        if (roll <= 0) return level;
      }
      return availableLevels[availableLevels.length - 1];
    };

    const targetCount = Math.min(quizCount, source.length);
    const picked: Quiz[] = [];
    const used = new Set<string>();
    let safety = 0;

    while (picked.length < targetCount && safety < targetCount * 80) {
      safety += 1;
      const level = pickLevel();
      const bucket = byLevel[level];
      if (!bucket || bucket.length === 0) continue;
      const candidate = bucket[Math.floor(Math.random() * bucket.length)];
      const key = `${candidate.level}-${candidate.topic}-${candidate.q}`;
      if (used.has(key)) continue;
      used.add(key);
      picked.push(candidate);
    }

    if (picked.length < targetCount) {
      [...source].sort(() => Math.random() - 0.5).forEach((candidate) => {
        const key = `${candidate.level}-${candidate.topic}-${candidate.q}`;
        if (picked.length < targetCount && !used.has(key)) {
          used.add(key);
          picked.push(candidate);
        }
      });
    }

    const randomizedPicked = picked.map((item) => {
      const options = item.a.map((text, index) => ({ text, originalIndex: index })).sort(() => Math.random() - 0.5);
      return { ...item, a: options.map((option) => option.text), correct: options.findIndex((option) => option.originalIndex === item.correct) };
    });

    setTestQuestions(randomizedPicked);
    setQuizMaxScore(randomizedPicked.reduce((sum, item) => sum + levelPoints(item.level), 0));
    setQuizIndex(0);
    setAnswer(null);
    setQuizScore(0);
    setQuizAnswered(0);
    setQuizStreak(0);
    setQuizFinished(false);
    playSound("ok", sound);
  }
  const assemblyComplete = state.batteryOK && state.leftClipOK && state.rightClipOK && state.coilOK && state.magnetOK;

  function snapToZone(id: PartId, x: number, y: number) {
    if (id === "pusher") return { x, y };
    const zone = zones.find((z) => z.id === id);
    if (!zone) return { x, y };
    const close = Math.abs(x - zone.x) <= zone.w / 1.25 && Math.abs(y - zone.y) <= zone.h / 1.25;
    return close ? { x: zone.x, y: zone.y } : { x, y };
  }

  function startTrayDrag(e: PointerEvent<HTMLButtonElement>, id: PartId) {
    setDrag({ id, source: "tray" });
    playSound("click", sound);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function startBenchDrag(e: PointerEvent<HTMLDivElement>, id: PartId) {
    const rect = benchRef.current?.getBoundingClientRect();
    const p = parts.find((part) => part.id === id);
    if (!rect || !p) return;
    setDrag({
      id,
      source: "bench",
      dx: e.clientX - rect.left - (p.x / 840) * rect.width,
      dy: e.clientY - rect.top - (p.y / 560) * rect.height,
    });
    playSound("click", sound);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveBench(e: PointerEvent<HTMLDivElement>) {
    if (!drag || drag.source !== "bench" || !benchRef.current) return;
    const rect = benchRef.current.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left - drag.dx) / rect.width) * 840, 45, 795);
    const y = clamp(((e.clientY - rect.top - drag.dy) / rect.height) * 560, 45, 515);

    setParts((old) => old.map((p) => p.id === drag.id ? { ...p, x, y, placed: true } : p));

    if (drag.id === "pusher") {
      const coil = parts.find((p) => p.id === "coil");
      if (coil?.placed) {
        const distanceToCoil = Math.hypot(x - coil.x, y - coil.y);
        if (distanceToCoil < 105) {
          if (state.allOK && wirePrep === "correct" && clipContact >= 45 && coilBalance >= 40) {
            setPushGiven(true);
            setPushMessage("Temas başarılı: bobin ilk hareketi aldı.");
            playSound("motor", sound, clamp(state.rpm / 1200, 0.4, 3));
          } else {
            setPushMessage("Çubuk değdi ama devre hazır değil.");
            playSound("bad", sound);
          }
        }
      }
    }
  }

  function releaseBench(e: PointerEvent<HTMLDivElement>) {
    if (!drag || !benchRef.current) {
      setDrag(null);
      return;
    }

    const rect = benchRef.current.getBoundingClientRect();

    if (drag.source === "tray") {
      const x = clamp(((e.clientX - rect.left) / rect.width) * 840, 45, 795);
      const y = clamp(((e.clientY - rect.top) / rect.height) * 560, 45, 515);
      const snapped = snapToZone(drag.id, x, y);

      if (drag.id === "coil" && wirePrep !== "correct") {
        setParts((old) => old.map((p) => p.id === drag.id ? { ...p, x: 80, y: 410, placed: false } : p));
        playSound("bad", sound);
      } else {
        setParts((old) => old.map((p) => p.id === drag.id ? { ...p, x: snapped.x, y: snapped.y, placed: true } : p));
        playSound("drop", sound);
      }
    } else {
      const item = parts.find((p) => p.id === drag.id);
      if (item) {
        const snapped = snapToZone(drag.id, item.x, item.y);
        setParts((old) => old.map((p) => p.id === drag.id ? { ...p, x: snapped.x, y: snapped.y, placed: true } : p));
      }
      playSound("drop", sound);
    }

    setDrag(null);
  }

  function startMagnetDrag(e: PointerEvent<HTMLDivElement>, id: "n" | "s") {
    const rect = magnetLabRef.current?.getBoundingClientRect();
    const item = id === "n" ? magnetN : magnetS;
    if (!rect) return;
    setMagnetDrag({
      id,
      dx: e.clientX - rect.left - (item.x / 840) * rect.width,
      dy: e.clientY - rect.top - (item.y / 560) * rect.height,
    });
    playSound("click", sound);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveMagnetLab(e: PointerEvent<HTMLDivElement>) {
    if (!magnetDrag || !magnetLabRef.current) return;
    const rect = magnetLabRef.current.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left - magnetDrag.dx) / rect.width) * 840, 70, 770);
    const y = clamp(((e.clientY - rect.top - magnetDrag.dy) / rect.height) * 560, 80, 500);
    if (magnetDrag.id === "n") setMagnetN({ x, y });
    else setMagnetS({ x, y });

    if (Math.random() > 0.9 && sandboxPhysics.rpmMagnitude > 350) {
      playSound("motor", sound);
    }
  }

  function resetMagnetSandbox() {
    setMagnetN({ x: 170, y: 280 });
    setMagnetS({ x: 670, y: 280 });
    setSandboxVoltage(1.5);
    setSandboxResistance(2.2);
    setSandboxTurns(28);
    setSandboxDiameter(7);
    setSandboxB(85);
    setSandboxFriction(18);
    playSound("click", sound);
  }

  function applyWirePrep(left: "coated" | "full" | "half", right: "coated" | "full" | "half") {
    setLeftEnd(left);
    setRightEnd(right);

    if (left === "full" && right === "half") setWirePrep("correct");
    else if (left !== "coated" || right !== "coated") setWirePrep("bothFull");
    else setWirePrep("none");
  }

  function setWireEnd(side: "left" | "right", value: "coated" | "full" | "half") {
    const nextLeft = side === "left" ? value : leftEnd;
    const nextRight = side === "right" ? value : rightEnd;
    applyWirePrep(nextLeft, nextRight);
    playSound("drop", sound);
  }

  function resetAll() {
    setParts(initialParts);
    setVoltage(1.5);
    setTurns(26);
    setCoilDiameter(7);
    setResistance(2.4);
    setMagneticFlux(80);
    setClipContact(75);
    setCoilBalance(72);
    setWirePrep("none");
    setLeftEnd("coated");
    setRightEnd("coated");
    setPushGiven(false);
    setPushMessage("Sol alttaki ilk hareket çubuğunu bobine değdir.");
  }

  return (
    <div className="app"><style>{css}</style><header className="hero"><div><div className="badge">BASİT ELEKTRİK MOTORU • SIFIRDAN KURULUM</div><h1>Deniz\'in Fizik Proje Ödevi</h1><h2>Basit Elektrik Motorunun Çalışma Prensibi ve Manyetik Alan Etkileşimleri</h2><p>
            Bu uygulama, basit bir doğru akım (DC) motorunun çalışma prensibini görselleştirmek amacıyla hazırlanmıştır. Simülasyonda elektrik akımı, manyetik alan ve oluşan tork arasındaki ilişki incelenebilmektedir. Hesaplamalar eğitim amaçlı ideal koşullar kabul edilerek yapılmıştır.
          </p><nav><button className={mode === "build" ? "active" : ""} onClick={() => { setMode("build"); playSound("click", sound); }}>Kurulum Simülasyonu</button><button className={mode === "magnet" ? "active" : ""} onClick={() => { setMode("magnet"); playSound("click", sound); }}>Mıknatıs Sandbox</button><button className={mode === "learn" ? "active" : ""} onClick={() => { setMode("learn"); playSound("click", sound); }}>Öğretici Bilgiler</button><button className={mode === "quiz" ? "active" : ""} onClick={() => { setMode("quiz"); playSound("click", sound); }}>Quiz</button></nav></div><aside className="statusPanel"><button className="sound" onClick={() => setSound(!sound)}>
            {sound ? <Volume2 /> : <VolumeX />}
            {sound ? "Ses açık" : "Ses kapalı"}
          </button><div className={mode === "magnet" ? (sandboxPhysics.rpm > 0 ? "status ok" : "status") : (state.success ? "status ok" : "status")}><b>{mode === "magnet" ? (sandboxPhysics.rpmMagnitude > 0 ? "Sandbox motor dönüyor" : "Sandbox alanı zayıf") : (state.success ? "Motor çalışıyor" : "Motor çalışmıyor")}</b><span>{mode === "magnet" ? (sandboxPhysics.rpmMagnitude > 0 ? `Bobin dönüyor: ${sandboxPhysics.rotationLabel}.` : "Bobin iki kutbun arasında ve alan eksenine yakın olmalı.") : (state.success ? "Kurulum doğru, bobin dönüyor." : state.issues[0] || "Kuruluma başla.")}</span></div></aside></header>

      {mode === "build" && (
        <main className="build"><aside className="tray"><h2><PackageIcon /> Malzeme Rafı</h2><p>Parçayı tut, tezgâha bırak. Sonra tezgâhta tekrar sürükleyebilirsin.</p><div className="trayItems">
              {initialParts.filter((part) => part.id !== "pusher").map((part) => (
                <div key={part.id} className={part.id === "coil" ? "trayWrap coilPrepWrap" : "trayWrap"}><button onPointerDown={(e) => startTrayDrag(e, part.id)}><PartIcon id={part.id} /><span><b>{partNames[part.id]}</b><small>{part.id === "coil" && wirePrep !== "correct" ? "Önce uçları soy" : partHint(part.id)}</small></span></button>

                  {part.id === "coil" && (
                    <div className="stripStation"><div className="stripPreview"><span className={`wireEnd ${leftEnd === "full" ? "strippedFull" : leftEnd === "half" ? "strippedHalf" : ""}`}>sol: {leftEnd === "full" ? "tam" : leftEnd === "half" ? "yarım" : "kaplı"}</span><div className="miniCoil"></div><span className={`wireEnd ${rightEnd === "full" ? "strippedFull" : rightEnd === "half" ? "strippedHalf" : ""}`}>sağ: {rightEnd === "full" ? "tam" : rightEnd === "half" ? "yarım" : "kaplı"}</span></div><div className="endControl"><b>Sol uç</b><button className={leftEnd === "coated" ? "active" : ""} onClick={() => setWireEnd("left", "coated")}>Kaplı</button><button className={leftEnd === "full" ? "active" : ""} onClick={() => setWireEnd("left", "full")}>Tam soy</button><button className={leftEnd === "half" ? "active" : ""} onClick={() => setWireEnd("left", "half")}>Yarım soy</button></div><div className="endControl"><b>Sağ uç</b><button className={rightEnd === "coated" ? "active" : ""} onClick={() => setWireEnd("right", "coated")}>Kaplı</button><button className={rightEnd === "full" ? "active" : ""} onClick={() => setWireEnd("right", "full")}>Tam soy</button><button className={rightEnd === "half" ? "active" : ""} onClick={() => setWireEnd("right", "half")}>Yarım soy</button></div><small className={wirePrep === "correct" ? "prepOk" : "prepWarn"}>
                        {wirePrep === "correct" ? "Doğru: sol tam, sağ yarım soyuldu." : "Doğru kurulum için sol tam, sağ yarım soyulmalı."}
                      </small><div className="commutatorMini"><b>Neden böyle?</b><span>Sol uç tam soyulunca sürekli temas eder. Sağ uç yarım soyulunca bobin yalnızca doğru açıda akım alır; bu basit komütatör etkisidir.</span></div></div>
                  )}
                </div>
              ))}
            </div><div className="checklist"><Check label="Pil yuvada" ok={state.batteryOK} /><Check label="Sol ataç takılı" ok={state.leftClipOK} /><Check label="Sağ ataç takılı" ok={state.rightClipOK} /><Check label="Bobin yatakta" ok={state.coilOK} /><Check label="Mıknatıs altta" ok={state.magnetOK} /><Check label="Tel uçları hazır" ok={wirePrep === "correct"} /><Check label="İlk hareket verildi" ok={pushGiven} /></div></aside><section className="benchPanel"><div className="benchTop"><h2><Move /> Deney Tezgâhı</h2><span>Parçaları kesikli hedef bölgelerin üstüne getir.</span></div><div
              ref={benchRef}
              className="bench"
              onPointerMove={moveBench}
              onPointerUp={releaseBench}
              onPointerCancel={() => setDrag(null)}
            ><div className="tableShadow"></div>

              {state.heat > 45 && (
                <div className={state.heat > 75 ? "heatWarning critical" : "heatWarning"}><FlameIcon /><div><b>{state.heat > 75 ? "Yüksek ısınma riski" : "Isınma riski var"}</b><span>
                      {state.heat.toFixed(0)}% • Akım fazla olabilir. Direnci artır, teması azaltma değil düzelt, voltajı düşür.
                    </span></div></div>
              )}

              {!assemblyComplete && zones.map((z) => (
                <div
                  className={`zone ${stateForZone(z.id, state) ? "zoneOK" : ""}`}
                  key={z.id}
                  style={{
                    left: `${(z.x / 840) * 100}%`,
                    top: `${(z.y / 560) * 100}%`,
                    width: `${(z.w / 840) * 100}%`,
                    height: `${(z.h / 560) * 100}%`,
                  }}
                >
                  {z.title}
                </div>
              ))}

              {state.magnetOK && <MagneticField strength={state.bTesla * 1000} />}

              {assemblyComplete && (
                <><div className="assembledWires"><span className="leftLead"></span><span className="rightLead"></span><span className="baseLead"></span></div><div className="assembledLabel">gri metal kontak/yatak parçası</div></>
              )}

              {parts.filter((p) => p.placed).map((part) => (
                <PlacedPart
                  key={part.id}
                  part={part}
                  rpm={state.rpm}
                  heat={state.heat}
                  wirePrep={wirePrep}
                  leftEnd={leftEnd}
                  rightEnd={rightEnd}
                  assemblyComplete={assemblyComplete}
                  onPointerDown={startBenchDrag}
                />
              ))}

              {drag?.source === "tray" && (
                <div className="ghostPart">
                  {partNames[drag.id]} bırakılıyor...
                </div>
              )}
            </div><div className="actionRow"><div className={pushGiven ? "pushHint ok" : "pushHint"}>
                {pushMessage}
              </div><button
                onClick={() => {
                  resetAll();
                  playSound("click", sound);
                }}
              ><RotateCcw size={16} /> Baştan Kur
              </button></div></section><aside className="controls"><h2><Settings2 /> Fiziksel Ayarlar</h2><Slider label="Pil Gerilimi" value={voltage} min={0.5} max={3} step={0.1} suffix="V" onChange={setVoltage} /><Slider label="Bobin Sarımı" value={turns} min={8} max={60} step={1} suffix="tur" onChange={setTurns} /><Slider label="Bobin Çapı" value={coilDiameter} min={3} max={12} step={0.1} suffix="cm" onChange={setCoilDiameter} /><Slider label="Tel/Temas Direnci" value={resistance} min={0.8} max={8} step={0.1} suffix="Ω" onChange={setResistance} /><Slider label="Mıknatıs Akı Yoğunluğu" value={magneticFlux} min={20} max={160} step={1} suffix="mT" onChange={setMagneticFlux} /><Slider label="Ataç-Pil Teması" value={clipContact} min={0} max={100} step={1} suffix="%" onChange={setClipContact} /><Slider label="Bobin Dengesi" value={coilBalance} min={0} max={100} step={1} suffix="%" onChange={setCoilBalance} /><div className="wirePrep"><b>Tel Ucu Hazırlığı</b></div></aside><section className="meters"><Meter label="Akım" value={state.current} suffix="A" max={1.8} /><Meter label="Alan ve Tork" value={state.bTesla * 1000} suffix="mT" max={160} /><Meter label="Alan ve Tork" value={state.torque * 100000} suffix="×10⁻⁵ N·m" max={60} /><Meter label="RPM" value={state.rpm} suffix="" max={3600} /><Meter label="Isı Riski" value={state.heat} suffix="%" max={100} danger={state.heat > 75} /></section></main>
      )}

      {mode === "magnet" && (
        <main className="magnetArena">
          <section className="magnetArenaPanel">
            <div className="benchTop">
              <h2><Magnet /> Mıknatıs Sandbox</h2>
              <span>Mıknatısları sürükle; manyetik alan yönünü, kuvveti ve bobinin dönüş yönünü canlı izle.</span>
            </div>

            <div
              ref={magnetLabRef}
              className="magnetArenaLab"
              onPointerMove={moveMagnetLab}
              onPointerUp={() => setMagnetDrag(null)}
              onPointerCancel={() => setMagnetDrag(null)}
            >
              <svg className="magnetFluxSvg" viewBox="0 0 840 560" preserveAspectRatio="none">
                <defs>
                  <marker id="magneticArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" />
                  </marker>
                </defs>
                {Array.from({ length: 11 }).map((_, i) => {
                  const offset = (i - 5) * 17;
                  const midY = (magnetN.y + magnetS.y) / 2 + offset;
                  const curve = i % 2 === 0 ? 105 : -105;
                  return (
                    <path
                      key={i}
                      className="fluxPath magneticPath"
                      style={{
                        opacity: sandboxPhysics.fieldOpacity,
                        animationDuration: `${sandboxPhysics.fieldSpeed}s`,
                      }}
                      markerEnd="url(#magneticArrow)"
                      d={`M ${magnetN.x} ${magnetN.y + offset} C ${magnetN.x + 130} ${midY + curve}, ${magnetS.x - 130} ${midY - curve}, ${magnetS.x} ${magnetS.y + offset}`}
                    />
                  );
                })}
                <text className="fluxLabel" x="420" y="92">Manyetik alan çizgileri: N → S</text>
              </svg>

              <div className="magnetReadout">
                <b>B: {Math.round(sandboxPhysics.bTesla * 1000)} mT</b>
                <b>τ: {(sandboxPhysics.torque * 100000).toFixed(2)}×10⁻⁵ N·m</b>
                <b>RPM: {Math.round(sandboxPhysics.rpm)}</b>
                <b>Alan: {sandboxPhysics.fieldLabel}</b>
                <b>Dönüş: {sandboxPhysics.rotationLabel}</b>
                <b>Kuvvet: {Math.round(sandboxPhysics.forceBetweenMagnets)}%</b>
                <b>Mesafe etkisi: %{Math.round(sandboxPhysics.distanceEffect * 100)}</b>
                <b>{sandboxPhysics.issue}</b>
              </div>

              <div
                className="fieldBridge magneticOnly"
                style={{
                  left: `${Math.min(magnetN.x, magnetS.x) / 840 * 100}%`,
                  top: `${(((magnetN.y + magnetS.y) / 2) / 560) * 100}%`,
                  width: `${Math.max(80, Math.abs(magnetS.x - magnetN.x)) / 840 * 100}%`,
                  opacity: sandboxPhysics.fieldOpacity,
                }}
              >
                <span></span>
              </div>

              <div className="arenaBattery">
                <b>{sandboxVoltage.toFixed(1)}V</b>
                <small>{sandboxPhysics.current.toFixed(2)}A</small>
              </div>

              <div className="arenaSupports"><i></i><i></i></div>

              <div
                className={
                  sandboxPhysics.rpmMagnitude > 0
                    ? `arenaCoil spinning ${sandboxPhysics.fieldDirection < 0 ? "reverse" : ""} ${sandboxPhysics.rpmMagnitude > 900 ? "fast" : ""} ${sandboxPhysics.rpmMagnitude > 2200 ? "ultraFast" : ""} ${sandboxPhysics.heat > 65 ? "hot" : ""}`
                    : `arenaCoil ${sandboxPhysics.heat > 65 ? "hot" : ""}`
                }
                style={{
                  animationDuration: `${clamp(3.2 - sandboxPhysics.rpmMagnitude / 1800, 0.09, 3.2)}s`,
                }}
              >
                <span className="arenaWire v"></span>
                <span className="arenaWire h"></span>
                {sandboxPhysics.rpmMagnitude > 650 && <span className="motionHalo"></span>}
                {sandboxPhysics.rpmMagnitude > 1600 && <span className="sparkBurst s1"></span>}
                {sandboxPhysics.rpmMagnitude > 3200 && <span className="sparkBurst s2"></span>}
                {sandboxPhysics.heat > 65 && <span className="heatGlow"></span>}
              </div>

              <div
                className="arenaMagnet north"
                style={{ left: `${(magnetN.x / 840) * 100}%`, top: `${(magnetN.y / 560) * 100}%` }}
                onPointerDown={(e) => startMagnetDrag(e, "n")}
              >
                <b>N</b>
                <small>B={sandboxB}mT</small>
              </div>

              <div
                className="arenaMagnet south"
                style={{ left: `${(magnetS.x / 840) * 100}%`, top: `${(magnetS.y / 560) * 100}%` }}
                onPointerDown={(e) => startMagnetDrag(e, "s")}
              >
                <b>S</b>
                <small>B={sandboxB}mT</small>
              </div>
            </div>
          </section>

          <aside className="magnetArenaControls">
            <h2><Settings2 /> Sandbox Ayarları</h2>
            <Slider label="Pil Gerilimi" value={sandboxVoltage} min={0.5} max={9} step={0.1} suffix="V" onChange={setSandboxVoltage} />
            <Slider label="Devre Direnci" value={sandboxResistance} min={0.4} max={12} step={0.1} suffix="Ω" onChange={setSandboxResistance} />
            <Slider label="Bobin Sarımı" value={sandboxTurns} min={5} max={90} step={1} suffix="tur" onChange={setSandboxTurns} />
            <Slider label="Bobin Çapı" value={sandboxDiameter} min={3} max={13} step={0.1} suffix="cm" onChange={setSandboxDiameter} />
            <Slider label="Mıknatıs Akı Yoğunluğu" value={sandboxB} min={15} max={180} step={1} suffix="mT" onChange={setSandboxB} />
            <Slider label="Mekanik Sürtünme" value={sandboxFriction} min={0} max={90} step={1} suffix="%" onChange={setSandboxFriction} />
            <div className="distanceGraph">
              <b>Mesafe → Dönüş Hızı</b>
              <svg viewBox="0 0 220 92" role="img" aria-label="Mıknatıs uzaklaştıkça bobin hızının azalmasını gösteren grafik">
                <path className="graphGrid" d="M 18 12 V 76 H 205" />
                <path className="graphCurve" d="M 22 18 C 58 20, 72 35, 91 51 C 112 70, 154 76, 202 76" />
                <circle cx={22 + clamp(sandboxPhysics.averageDistance, 0, 390) / 390 * 180} cy={18 + (1 - sandboxPhysics.distanceEffect) * 58} r="5" />
                <text x="18" y="88">yakın</text>
                <text x="171" y="88">uzak</text>
              </svg>
              <small>Uzaklık arttıkça B alanı hızlı düşer; çok zayıf alanda bobin statik sürtünmeyi yenemez.</small>
            </div>
            <button onClick={resetMagnetSandbox}><RotateCcw size={16} /> Sandbox Sıfırla</button>
          </aside>

          <section className="meters magnetArenaMeters">
            <Meter label="Akım" value={sandboxPhysics.current} suffix="A" max={4} />
            <Meter label="Alan ve Tork" value={sandboxPhysics.bTesla * 1000} suffix="mT" max={220} />
            <Meter label="|Tork|" value={sandboxPhysics.torqueMagnitude * 100000} suffix="×10⁻⁵ N·m" max={120} />
            <Meter label="|RPM|" value={sandboxPhysics.rpmMagnitude} suffix="" max={7200} />
            <Meter label="Mıknatıs Kuvveti" value={sandboxPhysics.forceBetweenMagnets} suffix="%" max={100} />
            <Meter label="Isı Riski" value={sandboxPhysics.heat} suffix="%" max={100} danger={sandboxPhysics.heat > 75} />
          </section>
        </main>
      )}

      {mode === "learn" && (
        <main className="learn"><Card title="Akım (I)" text="Elektrik yüklerinin iletken içindeki düzenli hareketidir. SI birimi amperdir (A). Bu uygulamada pil gerilimi ve dirençten I = V / R ile hesaplanır." /><Card title="Gerilim / Potansiyel Fark (V)" text="Yükleri devrede hareket ettiren enerji farkıdır. SI birimi volttur (V). AA pil yaklaşık 1.5 V kabul edilir." /><Card title="Direnç (R)" text="Akıma karşı gösterilen zorluktur. SI birimi ohmdur (Ω). Direnç artarsa aynı gerilimde akım azalır." /><Card title="Manyetik Alan / Akı Yoğunluğu (B)" text="Mıknatısın bobin üzerinde oluşturduğu manyetik etkinin ölçüsüdür. SI birimi tesladır (T). Uygulamada okunması kolay olsun diye militesla (mT) gösterilir." /><Card title="Bobin Alanı (A)" text="Bobinin kapladığı dairesel alandır. SI birimi metrekaredir (m²). Formül: A = πr². Bobin çapı artarsa alan artar." /><Card title="Sarım Sayısı (N)" text="Bakır telin kaç tur sarıldığını gösterir. Birimsizdir. Sarım sayısı artarsa ideal modelde tork artabilir." /><Card title="Tork / Dönme Momenti (τ)" text="Bir cismi döndürmeye çalışan etkidir. SI birimi newton metredir (N·m). Bobin için ideal maksimum tork τₘₐₓ ≈ N·I·A·B kabul edilir; gerçek tork bobinin açısına göre değişir." /><Card title="RPM" text="Dakikadaki dönüş sayısıdır. SI birimi değildir; pratik hız göstergesidir. Bu uygulamadaki RPM değeri deneyin yönünü göstermek için ölçeklenmiş bir simülasyon değeridir; gerçek ölçüm için takometre gerekir." /><Card title="Isı Riski" text="Direnç üzerinde ısıya dönüşen elektriksel güç P = I²R ile ilişkilidir. SI güç birimi wattır (W). Akım büyüdükçe ısınma riski hızlı artar; gerçek deneyde pil kısa devre yapılmamalı ve tel ısınırsa devre hemen ayrılmalıdır." /><Card title="Komütatör Etkisi" text="Basit okul motorunda bir tel ucunun yalnızca yarım soyulması, akımın her konumda aynı şekilde geçmesini engeller. Bu, akımın zamanlamasını ayarlayarak bobinin aynı yönde dönmesine yardım eder." /><Card title="Ataçların Görevi" text="Ataçlar hem bobin için mekanik yatak görevi görür hem de pil uçlarıyla elektriksel temas sağlar. Temas zayıfsa akım azalır." /><Card title="Manyetik Alan Yönü" text="Mıknatısın dış bölgesinde alan çizgileri N kutbundan S kutbuna doğru gösterilir. Bu yüzden çizgiler elektrik akımı değil, manyetik alanı temsil eder. Pil bağlantısı aynı kalırken N ve S kutupları yer değiştirirse manyetik alan yönü değişir; motorun tork yönü de tersine döner." /><MiniAnimation type="torque" title="Tork Animasyonu" text="Bobinin iki yanında oluşan zıt kuvvetler dönme momenti oluşturur." /><MiniAnimation type="field" title="Manyetik Alan Animasyonu" text="Alan çizgileri dış bölgede N kutbundan S kutbuna doğru ilerler." /><MiniAnimation type="current" title="Akım Animasyonu" text="Pil devrede potansiyel fark oluşturur; akım bobinden geçer." /><MiniAnimation type="commutator" title="Komütatör Animasyonu" text="Yarım soyulan uç, akımı doğru zamanda kesip vererek dönüşe yardım eder." /><Card title="Tel Ucu Soyma Mantığı" text="Basit motorda genelde bir uç tamamen, diğer uç yalnızca yarım soyulur. Tam uç sürekli elektrik teması sağlar; yarım uç ise bobin dönünce akımı belirli konumlarda kesip verir. Bu, basit komütatör etkisi oluşturur." /><Card title="Neden iki uç da tam soyulmuyor?" text="İki uç da tam soyulursa bobin bazı konumlarda ters yönde kuvvet alabilir veya takılıp kalabilir. Yarım soyulmuş uç, akımın zamanlamasını düzenler." /></main>
      )}
      {mode === "quiz" && (
        <main className="quiz quizHub">
          {quizPanel === "menu" && (
            <section className="quizBox quizMenu quizRebuildHero">
              <div>
                <p className="miniLabel">Değerlendirme bölümü</p>
                <h2><HelpCircle /> Fizik Bilgi Testi</h2>
                <p>Basit elektrik motoru, manyetik alan, akım ve tork konularındaki bilgilerinizi ölçmek için hazırlanmıştır.</p>
              </div>
              <div className="quizMenuGrid">
                <button className="quizMenuCard" onClick={() => { setQuizPanel("questions"); resetQuizRun(); playSound("click", sound); }}>
                  <b>Test Oluştur</b>
                  <span>Soru sayısı, konu ve zorluk seviyesini seç.</span>
                </button>
                <button className="quizMenuCard" onClick={() => { setQuizPanel("errors"); setChosenFix(null); playSound("click", sound); }}>
                  <b>Arıza Analizi</b>
                  <span>Motorun neden dönmediğini fiziksel olarak incele.</span>
                </button>
              </div>
            </section>
          )}

          {quizPanel === "questions" && (
            <section className="quizBox quizBuilder">
              <div className="quizTopBar"><button onClick={() => { setQuizPanel("menu"); playSound("click", sound); }}>← Quiz Merkezi</button><b>Akıllı Test Oluşturucu</b></div>
              {testQuestions.length === 0 && (
                <div className="builderGrid">
                  <div className="builderCard wide"><h2>Test ayarları</h2><label>Soru sayısı: <b>{quizCount}</b></label><input type="range" min="5" max="50" value={quizCount} onChange={(e) => setQuizCount(Number(e.target.value))} /><label>Konu filtresi</label><select value={topicFilter} onChange={(e) => setTopicFilter(e.target.value as typeof topicFilter)}>{(["Karışık", "Temel", "Alan ve Tork", "Hesaplama", "Arıza", "Güvenlik"] as const).map((topic) => <option key={topic}>{topic}</option>)}</select><p className="builderHint">Ağırlıklar soru seçilme ihtimalini belirler. Zor soru 3 puan, orta 2 puan, kolay 1 puandır.</p></div>
                  <div className="builderCard"><h3>{levelLabel("Kolay")}</h3><input type="range" min="0" max="100" value={easyWeight} onChange={(e) => setEasyWeight(Number(e.target.value))} /><b>%{easyWeight}</b><small>Parça görevi ve temel kavram.</small></div>
                  <div className="builderCard"><h3>{levelLabel("Orta")}</h3><input type="range" min="0" max="100" value={mediumWeight} onChange={(e) => setMediumWeight(Number(e.target.value))} /><b>%{mediumWeight}</b><small>Ohm yasası, tork ve mesafe.</small></div>
                  <div className="builderCard"><h3>{levelLabel("Zor")}</h3><input type="range" min="0" max="100" value={hardWeight} onChange={(e) => setHardWeight(Number(e.target.value))} /><b>%{hardWeight}</b><small>Arıza, yön değişimi, hesaplı tork.</small></div>
                  <button type="button" className="startTest" onClick={() => buildWeightedTest()}>Testi Oluştur ve Başlat</button>
                </div>
              )}
              {testQuestions.length > 0 && !quizFinished && (
                <>
                  <div className="quizMeta"><span>{currentQuiz.level} • {currentQuiz.topic} • {levelPoints(currentQuiz.level)} puan</span><span>{quizIndex + 1}/{filteredQuiz.length}</span></div>
                  <div className="quizProgress"><span style={{ width: `${((quizIndex + 1) / filteredQuiz.length) * 100}%` }}></span></div>
                  <div className="scoreBoard"><b>Puan: {quizScore}/{quizMaxScore}</b><b>Cevaplanan: {quizAnswered}</b><b>Seri: {quizStreak}</b><b>Başarı: %{quizPercent}</b></div>
                  {currentQuiz.visual && <QuestionVisual type={currentQuiz.visual} />}
                  <h2><HelpCircle /> {currentQuiz.q}</h2><div className="choices">{currentQuiz.a.map((choice, index) => (<button key={choice} className={answer === null ? "" : index === currentQuiz.correct ? "correct" : index === answer ? "wrong" : ""} onClick={() => { if (answer !== null) return; const isCorrect = index === currentQuiz.correct; setAnswer(index); setQuizAnswered((n) => n + 1); setQuizScore((n) => n + (isCorrect ? levelPoints(currentQuiz.level) : 0)); setQuizStreak((n) => isCorrect ? n + 1 : 0); playSound(isCorrect ? "ok" : "bad", sound); }}><span>{String.fromCharCode(65 + index)}</span>{choice}</button>))}</div>
                  {answer !== null && (<div className="answer"><b>{answer === currentQuiz.correct ? "Doğru." : "Yanlış."}</b><p>{currentQuiz.exp}</p>{answer !== currentQuiz.correct && <p><b>Doğru cevap:</b> {currentQuiz.a[currentQuiz.correct]}</p>}{currentQuiz.trap && <p className="trapNote"><b>Fizik tuzağı:</b> {currentQuiz.trap}</p>}<button onClick={() => { if (quizIndex + 1 >= filteredQuiz.length) setQuizFinished(true); else setQuizIndex(quizIndex + 1); setAnswer(null); playSound("click", sound); }}>{quizIndex + 1 >= filteredQuiz.length ? "Sonucu Göster" : "Sonraki Soru"}</button></div>)}
                </>
              )}
              {testQuestions.length > 0 && quizFinished && (<div className="resultPanel"><h2>Test Sonucu</h2><div className="resultScore">%{quizPercent}</div><p><b>{quizScore}/{quizMaxScore}</b> puan aldın. {quizPercent >= 85 ? "Sunum için çok güçlü." : quizPercent >= 60 ? "Temel iyi, hesaplama ve yön soruları tekrar edilmeli." : "Öğretmen karşısında riskli; öğretici bilgiler ve arıza bölümünü tekrar et."}</p><div className="resultActions"><button type="button" onClick={() => buildWeightedTest()}>Aynı Ayarlarla Yeni Test</button><button onClick={resetQuizRun}>Ayarları Değiştir</button></div></div>)}
            </section>
          )}

          {quizPanel === "errors" && (
            <section className="quizBox errorPanelInQuiz"><div className="quizTopBar"><button onClick={() => { setQuizPanel("menu"); playSound("click", sound); }}>← Quiz Merkezi</button><b>Arıza Simülasyonu</b></div><div className="scenarioTabs">{errorScenarios.map((scenario) => (<button key={scenario.id} className={selectedError === scenario.id ? "active" : ""} onClick={() => { setSelectedError(scenario.id); setChosenFix(null); playSound("click", sound); }}>{scenario.title}</button>))}</div><div className="errorWorkbench"><div className={`faultMotor fault-${currentError.id}`}><div className="faultBattery">AA 1.5V</div><div className="faultClip left"></div><div className="faultClip right"></div><div className="faultCoil"></div><div className="faultMagnet"><b>N</b><b>S</b></div><div className="faultLabel">{currentError.title}</div></div><div className="faultInfo"><h3>Belirti</h3><p>{currentError.visibleProblem}</p><h3>Fizik Açıklaması</h3><p>{currentError.explanation}</p></div></div><div className="fixChoices">{["Mıknatısı bobinin altına yaklaştır.", "Sol ucu tam, sağ ucu yarım soy.", "Ataç-pil temasını güçlendir.", "Bobini daha dengeli hale getir."].map((fix) => (<button key={fix} className={chosenFix === null ? "" : fix === currentError.correctFix ? "correct" : chosenFix === fix ? "wrong" : ""} onClick={() => { setChosenFix(fix); playSound(fix === currentError.correctFix ? "ok" : "bad", sound); }}>{fix}</button>))}</div>{chosenFix !== null && <div className="answer"><b>{chosenFix === currentError.correctFix ? "Arıza doğru çözüldü." : "Bu çözüm arızayı tam karşılamıyor."}</b><p>{chosenFix === currentError.correctFix ? currentError.explanation : `Doğru müdahale: ${currentError.correctFix}`}</p></div>}</section>
          )}
        </main>
      )}
    </div>
  );
}

function PackageIcon() {
  return <Zap />;
}

function FlameIcon() {
  return <span className="flameIcon">🔥</span>;
}

function partHint(id: PartId) {
  if (id === "battery") return "Gerilim kaynağı";
  if (id === "coil") return "Akım taşıyan bobin";
  if (id === "magnet") return "B alanı oluşturur";
  if (id === "pusher") return "Bobine ilk itme";
  return "Destek ve temas";
}

function PartIcon({ id }: { id: PartId }) {
  if (id === "battery") return <BatteryCharging />;
  if (id === "coil") return <Zap />;
  if (id === "magnet") return <Magnet />;
  if (id === "pusher") return <Move />;
  return <Paperclip />;
}

function stateForZone(id: PartId, state: {
  batteryOK: boolean;
  leftClipOK: boolean;
  rightClipOK: boolean;
  coilOK: boolean;
  magnetOK: boolean;
}) {
  if (id === "battery") return state.batteryOK;
  if (id === "leftClip") return state.leftClipOK;
  if (id === "rightClip") return state.rightClipOK;
  if (id === "coil") return state.coilOK;
  return state.magnetOK;
}

function Check({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className={ok ? "check ok" : "check"}><CheckCircle2 size={16} /><span>{label}</span></div>
  );
}

function PlacedPart({
  part,
  rpm,
  heat,
  wirePrep,
  leftEnd,
  rightEnd,
  assemblyComplete,
  onPointerDown,
}: {
  part: Part;
  rpm: number;
  heat: number;
  wirePrep: "correct" | "bothFull" | "none";
  leftEnd: "coated" | "full" | "half";
  rightEnd: "coated" | "full" | "half";
  assemblyComplete: boolean;
  onPointerDown: (e: PointerEvent<HTMLDivElement>, id: PartId) => void;
}) {
  return (
    <div
      className={`placed ${part.id}`}
      style={{ left: `${(part.x / 840) * 100}%`, top: `${(part.y / 560) * 100}%` }}
      onPointerDown={(e) => onPointerDown(e, part.id)}
    >
      {part.id === "battery" && <div className="batteryPart"><span>+</span><b>AA</b><small>1.5V</small><span>−</span></div>}
      {part.id === "leftClip" && (
        assemblyComplete ? <div className="mountedClip leftMounted"><span></span><i></i></div> : <div className="clipPart looseClip"><Paperclip /></div>
      )}
      {part.id === "rightClip" && (
        assemblyComplete ? <div className="mountedClip rightMounted"><span></span><i></i></div> : <div className="clipPart looseClip"><Paperclip /></div>
      )}
      {part.id === "magnet" && <div className="magnetPart"><b>N</b><i></i><b>S</b><small>bobin altı</small></div>}
      {part.id === "pusher" && <div className="pusherPart"><span></span><b>İT</b></div>}
      {part.id === "coil" && (
        <div
          className={rpm > 0 ? `coilPart spinning ${rpm > 900 ? "fast" : ""} ${rpm > 1800 ? "ultraFast" : ""}` : "coilPart"}
          style={{
            animationDuration: `${clamp(3 - rpm / 1350, 0.14, 3)}s`,
            ["--heat" as string]: `${clamp(heat / 100, 0, 1)}`,
          }}
        ><span className="coilWire vertical"></span><span className="coilWire horizontal"></span>
          {rpm > 650 && <span className="motionHalo"></span>}
          {rpm > 1200 && <span className="sparkBurst s1"></span>}
          {rpm > 1800 && <span className="sparkBurst s2"></span>}
          {heat > 65 && <span className="heatGlow"></span>}
          <em className={`tip leftTip ${leftEnd === "coated" ? "bad" : leftEnd === "half" ? "halfTip" : ""}`}>
            sol {leftEnd === "full" ? "tam" : leftEnd === "half" ? "yarım" : "kaplı"}
          </em><em className={`tip rightTip ${rightEnd === "coated" ? "bad" : rightEnd === "half" ? "halfTip" : ""}`}>
            sağ {rightEnd === "full" ? "tam" : rightEnd === "half" ? "yarım" : "kaplı"}
          </em></div>
      )}
    </div>
  );
}

function SandboxField({
  strength,
  center,
  angle,
  width,
}: {
  strength: number;
  center: { x: number; y: number };
  angle: number;
  width: number;
}) {
  const opacity = clamp(strength / 140, 0.08, 0.82);
  return (
    <div
      className="sandboxField"
      style={{
        left: `${(center.x / 840) * 100}%`,
        top: `${(center.y / 560) * 100}%`,
        width: `${(width / 840) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${angle}deg)`,
        opacity,
      }}
    >
      {[0, 1, 2, 3, 4].map((n) => (
        <span key={n} style={{ top: `${12 + n * 18}%` }}><i></i></span>
      ))}
    </div>
  );
}

function MagneticField({ strength }: { strength: number }) {
  const opacity = clamp(strength / 160, 0.1, 0.85);
  return (
    <div className="magneticField" style={{ opacity }}>
      {[0, 1, 2, 3, 4].map((n) => (
        <span key={n} style={{ top: `${22 + n * 13}%` }}><i></i></span>
      ))}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="slider"><div><span>{label}</span><b>{value.toFixed(step < 1 ? 1 : 0)} {suffix}</b></div><input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} /></label>
  );
}

function Meter({
  label,
  value,
  suffix,
  max,
  danger,
}: {
  label: string;
  value: number;
  suffix: string;
  max: number;
  danger?: boolean;
}) {
  const pct = clamp((value / max) * 100, 0, 100);
  const text = label === "Akım" || label === "Alan ve Tork" ? value.toFixed(2) : value.toFixed(0);
  return (
    <div className={danger ? "meter danger" : "meter"}><span>{label}</span><b>{text}<small>{suffix}</small></b><i><em style={{ width: `${pct}%` }}></em></i></div>
  );
}

function QuestionVisual({ type }: { type: string }) {
  return (
    <div className={`questionVisual visual-${type}`}>
      {type === "wire" && (
        <><span className="wireCoated">kaplı tel</span><span className="wireBlocked">akım geçmiyor</span></>
      )}
      {type === "coil" && (
        <><span className="visualCoil tilted"></span><span className="vibrationMark">titreşim</span></>
      )}
      {type === "formula" && (
        <code>τₘₐₓ ≈ N · I · A · B</code>
      )}
      {type === "magnet" && (
        <><span className="miniMagnet">N/S</span><span className="farCoil">bobin</span></>
      )}
    </div>
  );
}

function ProjectCard({ title, icon, items }: { title: string; icon: string; items: string[] }) {
  return (
    <section className="projectCard"><h3><span>{icon}</span> {title}</h3><ul>
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul></section>
  );
}

function MiniAnimation({ type, title, text }: { type: "torque" | "field" | "current" | "commutator"; title: string; text: string }) {
  return (
    <section className={`card miniAnim ${type}`}><h2><BookOpen /> {title}</h2><div className="miniStage">
        {type === "torque" && (
          <><span className="miniCoilAnim"></span><i className="forceArrow leftForce">F</i><i className="forceArrow rightForce">F</i></>
        )}

        {type === "field" && (
          <><b className="miniPole n">N</b><b className="miniPole s">S</b><span className="fieldArc a1"></span><span className="fieldArc a2"></span><span className="fieldArc a3"></span></>
        )}

        {type === "current" && (
          <><span className="miniBattery">1.5V</span><span className="currentWire"></span><i className="electron e1"></i><i className="electron e2"></i><i className="electron e3"></i></>
        )}

        {type === "commutator" && (
          <><span className="commCoil"></span><span className="commBrush"></span><span className="commHalf"></span><i className="pulseDot"></i></>
        )}
      </div><p>{text}</p></section>
  );
}

function Card({ title, text }: { title: string; text: string }) {
  return (
    <section className="card"><h2><BookOpen /> {title}</h2><p>{text}</p></section>
  );
}

const css = `
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: Inter, Arial, sans-serif;
  background:
    radial-gradient(circle at 10% 5%, rgba(34,211,238,.20), transparent 30%),
    radial-gradient(circle at 90% 0%, rgba(168,85,247,.18), transparent 30%),
    linear-gradient(135deg, #020617, #07111f, #111827);
  color: #e6fbff;
}
.app { min-height: 100vh; padding: 24px; }
.hero {
  display: grid;
  grid-template-columns: 1fr 330px;
  gap: 18px;
  margin-bottom: 18px;
}
.badge {
  width: fit-content;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(8,47,73,.62);
  border: 1px solid rgba(103,232,249,.28);
  color: #67e8f9;
  font-weight: 1000;
  letter-spacing: .08em;
}
h1 {
  margin: 12px 0;
  font-size: clamp(34px, 5vw, 74px);
  line-height: .9;
  letter-spacing: -.06em;
}
p { color: #bdd8e8; line-height: 1.55; }
nav { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
button {
  border: 0;
  border-radius: 16px;
  padding: 12px 14px;
  color: #ecfeff;
  background: linear-gradient(135deg, rgba(14,116,144,.9), rgba(37,99,235,.86));
  font-weight: 1000;
  cursor: pointer;
}
button.active {
  background: linear-gradient(135deg, #0891b2, #7c3aed);
  box-shadow: 0 0 24px rgba(34,211,238,.18);
}
.statusPanel {
  display: grid;
  gap: 12px;
  align-content: start;
}
.sound {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
}
.status {
  padding: 18px;
  border-radius: 24px;
  background: rgba(120,53,15,.22);
  border: 1px solid rgba(250,204,21,.24);
}
.status.ok {
  background: rgba(20,83,45,.18);
  border-color: rgba(34,197,94,.28);
}
.status b, .status span { display: block; }
.status span { margin-top: 6px; color: #dbeafe; }

.build {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr) 360px;
  gap: 18px;
}
.tray, .benchPanel, .controls, .meters, .learn .card, .quizBox {
  border: 1px solid rgba(148,163,184,.2);
  background: rgba(15,23,42,.78);
  backdrop-filter: blur(12px);
  border-radius: 28px;
  box-shadow: 0 20px 60px rgba(0,0,0,.24);
}
.tray, .benchPanel, .controls { padding: 18px; }
h2 { margin-top: 0; display: flex; align-items: center; gap: 10px; }
.trayItems { display: grid; gap: 10px; }
.trayWrap {
  display: grid;
  gap: 8px;
}
.trayItems button {
  width: 100%;
  display: flex;
  gap: 12px;
  text-align: left;
  align-items: center;
  background: rgba(2,6,23,.48);
  border: 1px solid rgba(103,232,249,.14);
  touch-action: none;
}
.trayItems svg { width: 30px; height: 30px; color: #67e8f9; }
.trayItems b, .trayItems small { display: block; }
.trayItems small { margin-top: 4px; color: #bdd8e8; }

.stripStation {
  padding: 10px;
  border-radius: 16px;
  background: rgba(15,23,42,.72);
  border: 1px solid rgba(251,146,60,.22);
}
.stripPreview {
  display: grid;
  grid-template-columns: 1fr 54px 1fr;
  gap: 7px;
  align-items: center;
  margin-bottom: 8px;
}
.miniCoil {
  height: 34px;
  border: 7px solid #b45309;
  border-left-color: #fed7aa;
  border-right-color: #92400e;
  border-radius: 50%;
  box-shadow: 0 0 12px rgba(251,146,60,.32);
}
.wireEnd {
  min-height: 30px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  background: linear-gradient(90deg, #7c2d12, #ea580c, #7c2d12);
  color: #ffedd5;
  font-size: 10px;
  font-weight: 1000;
  border: 1px solid rgba(251,146,60,.3);
}
.wireEnd.strippedFull {
  background: linear-gradient(90deg, #e5e7eb, #ffffff, #cbd5e1);
  color: #0f172a;
  box-shadow: 0 0 12px rgba(226,232,240,.35);
}
.wireEnd.strippedHalf {
  background: linear-gradient(90deg, #e5e7eb 0 52%, #ea580c 53% 100%);
  color: #0f172a;
  box-shadow: 0 0 12px rgba(226,232,240,.25);
}
.endControl {
  display: grid;
  grid-template-columns: 58px repeat(3, 1fr);
  gap: 5px;
  align-items: center;
  margin-top: 7px;
}
.endControl b {
  color: #fde68a;
  font-size: 11px;
}
.endControl button {
  padding: 7px 6px;
  font-size: 10px;
}
.prepOk, .prepWarn {
  display: block;
  margin-top: 8px;
  font-weight: 1000;
}
.prepOk { color: #bbf7d0 !important; }
.prepWarn { color: #fde68a !important; }
.commutatorMini {
  margin-top: 9px;
  padding: 9px;
  border-radius: 14px;
  background: rgba(8,47,73,.45);
  border: 1px solid rgba(103,232,249,.16);
}
.commutatorMini b {
  display: block;
  color: #67e8f9;
  font-size: 11px;
}
.commutatorMini span {
  display: block;
  margin-top: 4px;
  color: #dbeafe;
  font-size: 11px;
  line-height: 1.35;
}
.checklist {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}
.check {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 9px;
  border-radius: 12px;
  background: rgba(30,41,59,.55);
  color: #94a3b8;
}
.check.ok { color: #bbf7d0; background: rgba(22,101,52,.25); }
.benchTop {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  color: #cffafe;
}
.benchTop h2 { margin: 0 0 12px; }
.bench {
  position: relative;
  min-height: 560px;
  border-radius: 24px;
  overflow: hidden;
  user-select: none;
  touch-action: none;
  background:
    linear-gradient(90deg, rgba(34,211,238,.08) 1px, transparent 1px),
    linear-gradient(rgba(34,211,238,.08) 1px, transparent 1px),
    radial-gradient(circle at center, rgba(14,165,233,.12), transparent 35%),
    linear-gradient(180deg, rgba(15,23,42,.4), rgba(2,6,23,.88));
  background-size: 32px 32px, 32px 32px, auto, auto;
}
.tableShadow {
  position: absolute;
  left: 9%;
  right: 9%;
  bottom: 30px;
  height: 150px;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(120,53,15,.42), rgba(0,0,0,.22) 62%, transparent 72%);
}

.heatWarning {
  position: absolute;
  left: 50%;
  top: 54%;
  transform: translate(-50%, -50%);
  z-index: 9;
  width: min(420px, 88%);
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border-radius: 22px;
  background: rgba(120, 53, 15, .88);
  border: 1px solid rgba(251, 191, 36, .55);
  box-shadow: 0 0 34px rgba(251, 191, 36, .24), 0 18px 42px rgba(0,0,0,.35);
  backdrop-filter: blur(10px);
}
.heatWarning.critical {
  background: rgba(127, 29, 29, .9);
  border-color: rgba(248, 113, 113, .62);
  box-shadow: 0 0 42px rgba(239, 68, 68, .32), 0 18px 42px rgba(0,0,0,.35);
}
.heatWarning b {
  display: block;
  font-size: 18px;
  color: #fff7ed;
}
.heatWarning span {
  display: block;
  margin-top: 4px;
  color: #ffedd5;
  font-weight: 800;
  line-height: 1.35;
}
.flameIcon {
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  background: rgba(2,6,23,.35);
  font-size: 28px;
  flex: 0 0 auto;
  animation: heatPulse .72s ease-in-out infinite alternate;
}
@keyframes heatPulse {
  from { transform: scale(.95); filter: brightness(.9); }
  to { transform: scale(1.08); filter: brightness(1.2); }
}
.zone {
  position: absolute;
  transform: translate(-50%, -50%);
  display: grid;
  place-items: center;
  text-align: center;
  border: 2px dashed rgba(125,211,252,.32);
  background: rgba(14,165,233,.07);
  border-radius: 22px;
  color: rgba(219,234,254,.74);
  font-weight: 900;
  font-size: 12px;
  pointer-events: none;
}
.zoneOK {
  border-color: rgba(34,197,94,.65);
  background: rgba(34,197,94,.12);
  color: #bbf7d0;
}

.assembledWires {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
}
.assembledWires span {
  position: absolute;
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(90deg, #64748b, #f8fafc, #94a3b8);
  box-shadow: 0 0 14px rgba(226,232,240,.34);
}
.leftLead {
  left: 28%;
  top: 61%;
  width: 20%;
  transform: rotate(-32deg);
}
.rightLead {
  right: 28%;
  top: 61%;
  width: 20%;
  transform: rotate(32deg);
}
.baseLead {
  left: 33%;
  top: 73%;
  width: 34%;
}
.assembledLabel {
  position: absolute;
  left: 50%;
  top: 10px;
  transform: translateX(-50%);
  z-index: 8;
  padding: 9px 13px;
  border-radius: 999px;
  background: rgba(15,23,42,.72);
  border: 1px solid rgba(203,213,225,.28);
  color: #dbeafe;
  font-size: 12px;
  font-weight: 1000;
  pointer-events: none;
}
.pushHint {
  min-height: 46px;
  display: flex;
  align-items: center;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(120,53,15,.28);
  border: 1px solid rgba(251,191,36,.3);
  color: #fde68a;
  font-weight: 1000;
}
.pushHint.ok {
  background: rgba(20,83,45,.28);
  border-color: rgba(34,197,94,.42);
  color: #bbf7d0;
}
.pusherPart {
  width: 118px;
  height: 28px;
  border-radius: 999px;
  background: linear-gradient(90deg, #64748b, #f8fafc, #94a3b8);
  border: 1px solid rgba(255,255,255,.32);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 9px;
  color: #0f172a;
  font-weight: 1000;
  box-shadow: 0 16px 30px rgba(0,0,0,.35);
}
.pusherPart span {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #f97316;
  box-shadow: 0 0 12px rgba(249,115,22,.65);
}
.pusherPart b {
  font-size: 12px;
}
.placed {
  position: absolute;
  transform: translate(-50%, -50%);
  z-index: 4;
  cursor: grab;
  touch-action: none;
}
.placed:active { cursor: grabbing; scale: 1.03; }
.batteryPart {
  width: 270px;
  height: 66px;
  border-radius: 999px;
  background: linear-gradient(90deg, #334155, #facc15 18%, #fde68a 50%, #facc15 82%, #334155);
  display: flex;
  justify-content: space-around;
  align-items: center;
  color: #111827;
  box-shadow: 0 18px 36px rgba(0,0,0,.35);
}
.batteryPart span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #111827;
  color: #fff;
}
.batteryPart b { font-size: 28px; }
.batteryPart small { font-weight: 1000; }
.clipPart.looseClip {
  width: 96px;
  height: 96px;
  display: grid;
  place-items: center;
  border-radius: 20px;
  background:
    radial-gradient(circle at 30% 22%, rgba(255,255,255,.42), transparent 28%),
    linear-gradient(135deg, rgba(148,163,184,.28), rgba(51,65,85,.18));
  border: 1px solid rgba(226,232,240,.36);
  box-shadow: inset 0 0 18px rgba(255,255,255,.10), 0 14px 26px rgba(0,0,0,.34);
}
.clipPart.looseClip svg {
  width: 82px;
  height: 82px;
  display: block;
  color: #d1d5db;
  stroke-width: 1.7;
  filter:
    drop-shadow(0 1px 0 rgba(255,255,255,.6))
    drop-shadow(0 10px 18px rgba(0,0,0,.35));
}
.mountedClip {
  position: relative;
  width: 110px;
  height: 118px;
  border-radius: 20px;
  background:
    radial-gradient(circle at 30% 20%, rgba(255,255,255,.32), transparent 26%),
    linear-gradient(135deg, rgba(226,232,240,.25), rgba(71,85,105,.18));
  border: 1px solid rgba(226,232,240,.38);
  box-shadow: inset 0 0 18px rgba(255,255,255,.10), 0 14px 26px rgba(0,0,0,.32);
}
.mountedClip span {
  position: absolute;
  left: 50%;
  top: 12px;
  transform: translateX(-50%);
  width: 14px;
  height: 86px;
  border-radius: 999px;
  background: linear-gradient(90deg, #64748b, #f8fafc, #94a3b8);
  box-shadow: 0 0 12px rgba(226,232,240,.35);
}
.mountedClip i {
  position: absolute;
  left: 50%;
  bottom: 10px;
  transform: translateX(-50%);
  width: 74px;
  height: 16px;
  border-radius: 999px;
  background: linear-gradient(180deg, #f8fafc, #94a3b8);
  box-shadow: 0 0 12px rgba(226,232,240,.32);
}
.mountedClip::after {
  content: "metal kontak";
  position: absolute;
  left: 50%;
  bottom: -18px;
  transform: translateX(-50%);
  color: #cbd5e1;
  font-size: 10px;
  white-space: nowrap;
  font-weight: 1000;
}
.magnetPart {
  position: relative;
  width: 138px;
  height: 78px;
  border-radius: 18px;
  display: flex;
  overflow: hidden;
  box-shadow: 0 18px 36px rgba(0,0,0,.35), 0 0 26px rgba(96,165,250,.16);
  border: 1px solid rgba(255,255,255,.18);
}
.magnetPart b { flex: 1; display: grid; place-items: center; font-size: 28px; }
.magnetPart b:first-child { background: linear-gradient(180deg, #fb7185, #b91c1c); }
.magnetPart b:nth-child(3) { background: linear-gradient(180deg, #60a5fa, #1d4ed8); }
.magnetPart i { width: 14px; background: #f8fafc; }
.magnetPart small {
  position: absolute;
  left: 50%;
  bottom: 4px;
  transform: translateX(-50%);
  font-size: 9px;
  color: #0f172a;
  background: rgba(255,255,255,.78);
  border-radius: 999px;
  padding: 2px 6px;
  font-weight: 1000;
}
.coilPart {
  position: relative;
  width: 150px;
  height: 150px;
  border: 13px solid #b45309;
  border-left-color: #fed7aa;
  border-right-color: #92400e;
  border-radius: 50%;
  box-shadow: 0 0 34px rgba(251,146,60,.35), inset 0 0 20px rgba(255,255,255,.1);
}
.coilPart.spinning { animation: spin linear infinite; }
.coilPart.fast {
  filter: drop-shadow(0 0 18px rgba(251,146,60,.55));
}
.motionHalo {
  position: absolute;
  inset: -18px;
  border-radius: 50%;
  border: 8px solid rgba(251,191,36,.18);
  border-left-color: rgba(251,191,36,.7);
  border-right-color: rgba(251,146,60,.5);
  filter: blur(1px);
  animation: haloSpin .18s linear infinite;
  box-shadow: 0 0 34px rgba(251,146,60,.22);
}
.coilPart.fast .coilWire {
  filter: blur(.7px);
  opacity: .78;
}
.tip.halfTip {
  background: linear-gradient(90deg, #e5e7eb 0 52%, #ea580c 53% 100%);
}
@keyframes haloSpin { to { transform: rotate(360deg); } }
.coilWire {
  position: absolute;
  left: 50%;
  top: -42px;
  width: 10px;
  height: 225px;
  border-radius: 999px;
  transform: translateX(-50%);
  background: linear-gradient(180deg, #fff7ed, #fb923c, #fff7ed);
}
.coilWire.horizontal { transform: translateX(-50%) rotate(90deg); }
.tip {
  position: absolute;
  top: 64px;
  padding: 5px 8px;
  border-radius: 999px;
  font-size: 9px;
  background: #fde68a;
  color: #111827;
  font-weight: 1000;
  font-style: normal;
}
.leftTip { left: -44px; }
.rightTip { right: -54px; }
.tip.bad { background: #fecaca; color: #7f1d1d; }
.magneticField {
  position: absolute;
  left: 25%;
  right: 25%;
  top: 250px;
  height: 170px;
  pointer-events: none;
  filter: drop-shadow(0 0 12px rgba(34,211,238,.35));
}
.magneticField span {
  position: absolute;
  left: 0;
  right: 0;
  height: 34px;
  border-top: 2px dashed rgba(103,232,249,.75);
  border-radius: 50%;
}
.magneticField i {
  position: absolute;
  right: 8%;
  top: -5px;
  border-left: 8px solid rgba(103,232,249,.95);
  border-top: 5px solid transparent;
  border-bottom: 5px solid transparent;
}
.ghostPart {
  position: absolute;
  left: 18px;
  top: 18px;
  padding: 10px 12px;
  border-radius: 999px;
  background: rgba(14,165,233,.2);
  color: #bae6fd;
  font-weight: 900;
}
.actionRow {
  display: flex;
  gap: 10px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.controls {
  max-height: 760px;
  overflow: auto;
}
.slider {
  display: block;
  margin: 14px 0;
  padding: 13px;
  border-radius: 18px;
  background: rgba(2,6,23,.46);
}
.slider div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 9px;
}
.slider span { color: #c7e8f5; font-weight: 800; }
.slider b { color: #67e8f9; }
input[type="range"] { width: 100%; accent-color: #22d3ee; }
.wirePrep {
  display: grid;
  gap: 9px;
  margin-top: 14px;
  padding: 13px;
  border-radius: 18px;
  background: rgba(2,6,23,.46);
}
.wirePrep p {
  margin: 0;
  font-size: 13px;
  color: #bdd8e8;
}
.meters {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
  padding: 16px;
}
.meter {
  padding: 16px;
  border-radius: 20px;
  background: rgba(2,6,23,.48);
  border: 1px solid rgba(103,232,249,.15);
}
.meter span { color: #a5f3fc; font-weight: 900; }
.meter b {
  display: block;
  margin: 10px 0;
  font-size: 28px;
}
.meter small { font-size: 12px; margin-left: 4px; color: #bdd8e8; }
.meter i {
  display: block;
  height: 10px;
  border-radius: 999px;
  background: rgba(51,65,85,.9);
  overflow: hidden;
}
.meter em {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #22c55e, #22d3ee, #3b82f6);
}
.meter.danger {
  border-color: rgba(239,68,68,.4);
  background: rgba(127,29,29,.22);
}
.meter.danger em { background: linear-gradient(90deg, #f97316, #ef4444); }
.magnetMode {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 18px;
}
.magnetLabPanel, .magnetControls {
  border: 1px solid rgba(148,163,184,.2);
  background: rgba(15,23,42,.78);
  backdrop-filter: blur(12px);
  border-radius: 28px;
  box-shadow: 0 20px 60px rgba(0,0,0,.24);
  padding: 18px;
}
.magnetLab {
  position: relative;
  min-height: 560px;
  border-radius: 24px;
  overflow: hidden;
  user-select: none;
  touch-action: none;
  background:
    linear-gradient(90deg, rgba(34,211,238,.08) 1px, transparent 1px),
    linear-gradient(rgba(34,211,238,.08) 1px, transparent 1px),
    radial-gradient(circle at center, rgba(14,165,233,.12), transparent 35%),
    linear-gradient(180deg, rgba(15,23,42,.4), rgba(2,6,23,.88));
  background-size: 32px 32px, 32px 32px, auto, auto;
}
.sandboxField {
  position: absolute;
  height: 220px;
  pointer-events: none;
  z-index: 2;
  filter: drop-shadow(0 0 12px rgba(34,211,238,.34));
}
.sandboxField span {
  position: absolute;
  left: 0;
  right: 0;
  height: 36px;
  border-top: 2px dashed rgba(103,232,249,.75);
  border-radius: 50%;
}
.sandboxField i {
  position: absolute;
  right: 5%;
  top: -5px;
  border-left: 8px solid rgba(103,232,249,.95);
  border-top: 5px solid transparent;
  border-bottom: 5px solid transparent;
}
.fieldHint {
  position: absolute;
  left: 50%;
  top: 64%;
  transform: translateX(-50%);
  z-index: 8;
  width: min(480px, 86%);
  padding: 12px 14px;
  border-radius: 18px;
  background: rgba(120,53,15,.78);
  border: 1px solid rgba(251,191,36,.38);
  color: #fde68a;
  font-weight: 1000;
  text-align: center;
  box-shadow: 0 18px 36px rgba(0,0,0,.28);
}
.sandboxBattery {
  position: absolute;
  left: 50%;
  bottom: 82px;
  transform: translateX(-50%);
  width: 290px;
  height: 64px;
  border-radius: 999px;
  background: linear-gradient(90deg, #334155, #facc15 18%, #fde68a 50%, #facc15 82%, #334155);
  display: flex;
  justify-content: space-around;
  align-items: center;
  color: #111827;
  font-weight: 1000;
  box-shadow: 0 18px 36px rgba(0,0,0,.35);
}
.sandboxBattery span {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #111827;
  color: #fff;
}
.sandboxSupports {
  position: absolute;
  left: 50%;
  top: 286px;
  width: 360px;
  transform: translateX(-50%);
  display: flex;
  justify-content: space-between;
}
.sandboxSupports i {
  width: 98px;
  height: 10px;
  border-radius: 999px;
  background: linear-gradient(90deg, #64748b, #e2e8f0, #64748b);
}
.sandboxCoil {
  position: absolute;
  left: 50%;
  top: 260px;
  transform: translate(-50%, -50%);
  width: 150px;
  height: 150px;
  border: 13px solid #b45309;
  border-left-color: #fed7aa;
  border-right-color: #92400e;
  border-radius: 50%;
  box-shadow: 0 0 34px rgba(251,146,60,.35), inset 0 0 20px rgba(255,255,255,.1);
  z-index: 4;
}
.sandboxCoil.spinning { animation: sandboxSpin linear infinite; }
.sandboxMagnet {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 108px;
  height: 126px;
  border-radius: 22px;
  display: grid;
  place-items: center;
  z-index: 5;
  cursor: grab;
  touch-action: none;
  box-shadow: 0 18px 40px rgba(0,0,0,.35), 0 0 30px rgba(255,255,255,.08);
  border: 1px solid rgba(255,255,255,.22);
}
.sandboxMagnet:active { cursor: grabbing; scale: 1.04; }
.sandboxMagnet b { font-size: 42px; }
.sandboxMagnet small { font-size: 12px; font-weight: 1000; }
.sandboxMagnet.north { background: linear-gradient(180deg, #fb7185, #b91c1c 60%, #450a0a); }
.sandboxMagnet.south { background: linear-gradient(180deg, #60a5fa, #1d4ed8 60%, #172554); }
.magnetMeters { grid-column: 1 / -1; }
@keyframes sandboxSpin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}

.learn {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
}
.card { padding: 20px; }
.quiz {
  min-height: 560px;
  display: grid;
  place-items: center;
}
.quizBox {
  width: min(920px, 100%);
  padding: 24px;
}
.quizMeta {
  display: flex;
  justify-content: space-between;
  color: #67e8f9;
  font-weight: 1000;
  margin-bottom: 12px;
}
.choices {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.correct { background: linear-gradient(135deg, #16a34a, #22c55e) !important; }
.wrong { background: linear-gradient(135deg, #b91c1c, #ef4444) !important; }
.answer {
  margin-top: 16px;
  padding: 16px;
  border-radius: 20px;
  background: rgba(14,165,233,.12);
  border: 1px solid rgba(103,232,249,.16);
}

.quizProgress {
  height: 10px;
  border-radius: 999px;
  background: rgba(148,163,184,.18);
  overflow: hidden;
  margin-bottom: 12px;
}
.quizProgress span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #22d3ee, #a78bfa);
}
.scoreBoard {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin: 12px 0 16px;
}
.scoreBoard b {
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(15,23,42,.74);
  border: 1px solid rgba(103,232,249,.16);
  color: #dff7ff;
}
.trapNote {
  border-left: 3px solid #f59e0b;
  padding-left: 10px;
  color: #fde68a;
}

.quizRebuildHero { display: grid; grid-template-columns: 1.15fr .85fr; gap: 18px; align-items: center; }
.quizMenuGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: stretch; }
.quizMenuCard { min-height: 116px; padding: 18px; border-radius: 22px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 8px; text-align: left; white-space: normal; line-height: 1.35; }
.quizMenuCard b { display: block; font-size: 18px; color: #f8fafc; }
.quizMenuCard span { display: block; color: #bdd8e8; font-size: 14px; font-weight: 700; }
.miniLabel { color: #67e8f9; font-weight: 1000; text-transform: uppercase; letter-spacing: .08em; margin: 0 0 8px; }
.quizBuilder select { width: 100%; padding: 12px 14px; border-radius: 14px; color: #e0f2fe; background: rgba(15,23,42,.9); border: 1px solid rgba(103,232,249,.2); }
.builderGrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.builderCard { padding: 16px; border-radius: 22px; background: rgba(15,23,42,.74); border: 1px solid rgba(103,232,249,.16); }
.builderCard.wide { grid-column: 1 / -1; }
.builderCard label, .builderCard b, .builderCard small { display: block; margin-top: 8px; }
.builderCard small, .builderHint { color: #bdd8e8; }
.builderCard input[type="range"] { width: 100%; accent-color: #22d3ee; }
.startTest { grid-column: 1 / -1; min-height: 58px; font-size: 16px; font-weight: 1000; }
.choices button { display: flex; align-items: center; gap: 10px; text-align: left; }
.choices button span { display: grid; place-items: center; min-width: 28px; height: 28px; border-radius: 999px; background: rgba(255,255,255,.14); font-weight: 1000; }
.resultPanel { text-align: center; padding: 24px; border-radius: 24px; background: rgba(14,165,233,.12); border: 1px solid rgba(103,232,249,.18); }
.resultScore { font-size: 68px; font-weight: 1000; color: #67e8f9; text-shadow: 0 0 24px rgba(34,211,238,.45); }
.resultActions { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }

@keyframes spin { to { transform: rotate(360deg); } }


.projectMode, .errorMode {
  display: grid;
  gap: 18px;
}
.projectHero, .errorPanel {
  border: 1px solid rgba(148,163,184,.2);
  background: rgba(15,23,42,.78);
  backdrop-filter: blur(12px);
  border-radius: 28px;
  box-shadow: 0 20px 60px rgba(0,0,0,.24);
  padding: 22px;
}
.projectHero {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  align-items: center;
}
.projectBadge {
  min-width: 230px;
  padding: 16px;
  border-radius: 22px;
  background: rgba(14,165,233,.15);
  border: 1px solid rgba(103,232,249,.22);
}
.projectBadge b, .projectBadge span {
  display: block;
}
.projectBadge span {
  margin-top: 6px;
  color: #bdd8e8;
}
.projectGrid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}
.projectCard {
  border: 1px solid rgba(148,163,184,.2);
  background: rgba(15,23,42,.78);
  border-radius: 24px;
  padding: 18px;
  box-shadow: 0 18px 42px rgba(0,0,0,.2);
}
.projectCard h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 0;
  color: #67e8f9;
}
.projectCard ul {
  padding-left: 20px;
  margin-bottom: 0;
}
.projectCard li {
  margin: 9px 0;
  color: #dbeafe;
  line-height: 1.4;
}
.reportCard {
  grid-column: span 2;
}
.reportCard p {
  color: #dbeafe;
}
.errorHeader {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}
.errorStatus {
  min-width: 220px;
  padding: 14px;
  border-radius: 18px;
  background: rgba(120,53,15,.22);
  border: 1px solid rgba(250,204,21,.28);
}
.errorStatus b, .errorStatus span {
  display: block;
}
.errorStatus span {
  margin-top: 5px;
  color: #fde68a;
}
.scenarioTabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 16px 0;
}
.errorWorkbench {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 18px;
  align-items: stretch;
}
.faultMotor {
  position: relative;
  min-height: 360px;
  border-radius: 24px;
  overflow: hidden;
  background:
    linear-gradient(90deg, rgba(34,211,238,.08) 1px, transparent 1px),
    linear-gradient(rgba(34,211,238,.08) 1px, transparent 1px),
    radial-gradient(circle at center, rgba(14,165,233,.11), transparent 35%),
    rgba(2,6,23,.65);
  background-size: 32px 32px, 32px 32px, auto;
}
.faultBattery {
  position: absolute;
  left: 50%;
  bottom: 54px;
  transform: translateX(-50%);
  width: 230px;
  height: 54px;
  border-radius: 999px;
  background: linear-gradient(90deg, #334155, #facc15 18%, #fde68a 50%, #facc15 82%, #334155);
  color: #111827;
  display: grid;
  place-items: center;
  font-weight: 1000;
}
.faultClip {
  position: absolute;
  bottom: 112px;
  width: 42px;
  height: 120px;
  border: 7px solid #cbd5e1;
  border-bottom: 0;
  border-radius: 18px 18px 4px 4px;
  box-shadow: 0 10px 22px rgba(0,0,0,.3);
}
.faultClip.left { left: calc(50% - 170px); }
.faultClip.right { right: calc(50% - 170px); }
.faultCoil {
  position: absolute;
  left: 50%;
  top: 132px;
  transform: translateX(-50%);
  width: 135px;
  height: 135px;
  border: 12px solid #b45309;
  border-left-color: #fed7aa;
  border-right-color: #92400e;
  border-radius: 50%;
  box-shadow: 0 0 28px rgba(251,146,60,.28);
}
.faultMagnet {
  position: absolute;
  left: 50%;
  top: 246px;
  transform: translateX(-50%);
  width: 130px;
  height: 62px;
  border-radius: 18px;
  display: flex;
  overflow: hidden;
  box-shadow: 0 16px 30px rgba(0,0,0,.34);
}
.faultMagnet b {
  flex: 1;
  display: grid;
  place-items: center;
  font-size: 26px;
}
.faultMagnet b:first-child { background: #ef4444; }
.faultMagnet b:last-child { background: #3b82f6; }
.faultLabel {
  position: absolute;
  left: 18px;
  top: 18px;
  padding: 9px 12px;
  border-radius: 999px;
  background: rgba(127,29,29,.5);
  color: #fecaca;
  font-weight: 1000;
}
.fault-farMagnet .faultMagnet {
  top: 315px;
  opacity: .65;
}
.fault-unstrippedWire .faultCoil {
  filter: grayscale(.65);
  border-color: #7c2d12;
}
.fault-weakClip .faultClip {
  opacity: .45;
  border-style: dashed;
}
.fault-unbalancedCoil .faultCoil {
  transform: translateX(-50%) rotate(15deg);
  border-left-width: 6px;
  border-right-width: 18px;
}
.faultInfo {
  padding: 18px;
  border-radius: 22px;
  background: rgba(2,6,23,.45);
  border: 1px solid rgba(148,163,184,.16);
}
.faultInfo h3 {
  color: #67e8f9;
  margin-bottom: 6px;
}
.fixChoices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-top: 16px;
}



/* Realistic motor animation upgrade */
.coilPart {
  --heat: 0;
  border-color: color-mix(in srgb, #b45309 calc(100% - var(--heat) * 55%), #ef4444 calc(var(--heat) * 55%));
}
.coilPart.spinning.fast {
  animation-name: spin, motorShake;
  animation-duration: inherit, .08s;
  animation-timing-function: linear, linear;
  animation-iteration-count: infinite, infinite;
}
.coilPart.spinning.ultraFast {
  filter: blur(.25px) drop-shadow(0 0 24px rgba(251,146,60,.65));
}
.coilPart.spinning.ultraFast::after {
  content: "";
  position: absolute;
  inset: -10px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(251,191,36,.16), transparent 62%);
  animation: diskBlur .16s linear infinite;
}
.heatGlow {
  position: absolute;
  inset: -22px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(239,68,68,.24), rgba(249,115,22,.14), transparent 68%);
  animation: heatGlowPulse .55s ease-in-out infinite alternate;
  pointer-events: none;
}
.sparkBurst {
  position: absolute;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #fef08a;
  box-shadow: 0 0 16px #facc15, 0 0 28px #fb923c;
  z-index: 7;
  animation: sparkPop .38s linear infinite;
}
.sparkBurst.s1 { right: -18px; top: 38%; }
.sparkBurst.s2 { left: -16px; bottom: 34%; animation-delay: .17s; }
@keyframes motorShake {
  0%, 100% { translate: 0 0; }
  25% { translate: .8px -.6px; }
  50% { translate: -.7px .7px; }
  75% { translate: .5px .8px; }
}
@keyframes diskBlur {
  to { transform: rotate(360deg); }
}
@keyframes heatGlowPulse {
  from { opacity: .35; transform: scale(.96); }
  to { opacity: .9; transform: scale(1.05); }
}
@keyframes sparkPop {
  0% { opacity: 0; transform: scale(.2) translate(0,0); }
  30% { opacity: 1; transform: scale(1.25) translate(5px,-5px); }
  100% { opacity: 0; transform: scale(.5) translate(13px,-14px); }
}

/* Mini teaching animations */
.miniAnim {
  overflow: hidden;
}
.miniStage {
  position: relative;
  height: 170px;
  border-radius: 20px;
  background:
    linear-gradient(90deg, rgba(34,211,238,.08) 1px, transparent 1px),
    linear-gradient(rgba(34,211,238,.08) 1px, transparent 1px),
    rgba(2,6,23,.48);
  background-size: 24px 24px;
  margin: 12px 0;
  overflow: hidden;
}
.miniCoilAnim {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 76px;
  height: 76px;
  border: 9px solid #f97316;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  animation: miniSpin 1.3s linear infinite;
}
.forceArrow {
  position: absolute;
  width: 44px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  background: rgba(34,211,238,.22);
  color: #cffafe;
  font-style: normal;
  font-weight: 1000;
}
.leftForce { left: 20%; top: 35%; animation: forceLeft .8s ease-in-out infinite alternate; }
.rightForce { right: 20%; bottom: 35%; animation: forceRight .8s ease-in-out infinite alternate; }
.miniPole {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 58px;
  height: 82px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  font-size: 28px;
}
.miniPole.n { left: 20px; background: #ef4444; }
.miniPole.s { right: 20px; background: #3b82f6; }
.fieldArc {
  position: absolute;
  left: 82px;
  right: 82px;
  height: 32px;
  border-top: 2px dashed rgba(103,232,249,.8);
  border-radius: 50%;
  animation: fieldFlow 1.2s linear infinite;
}
.fieldArc.a1 { top: 36px; }
.fieldArc.a2 { top: 70px; }
.fieldArc.a3 { top: 104px; }
.miniBattery {
  position: absolute;
  left: 18px;
  top: 58px;
  width: 86px;
  height: 46px;
  border-radius: 999px;
  background: linear-gradient(90deg, #334155, #facc15, #fde68a);
  color: #111827;
  display: grid;
  place-items: center;
  font-weight: 1000;
}
.currentWire {
  position: absolute;
  left: 104px;
  right: 22px;
  top: 80px;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(90deg, #fed7aa, #f97316, #fed7aa);
}
.electron {
  position: absolute;
  top: 75px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #67e8f9;
  box-shadow: 0 0 14px rgba(103,232,249,.8);
  animation: electronMove 1.4s linear infinite;
}
.e1 { left: 112px; }
.e2 { left: 142px; animation-delay: .25s; }
.e3 { left: 172px; animation-delay: .5s; }
.commCoil {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 88px;
  height: 88px;
  border: 9px solid #f97316;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  animation: miniSpin 1.4s linear infinite;
}
.commBrush {
  position: absolute;
  left: calc(50% + 48px);
  top: 50%;
  width: 48px;
  height: 8px;
  border-radius: 999px;
  background: #cbd5e1;
}
.commHalf {
  position: absolute;
  left: calc(50% + 27px);
  top: calc(50% - 18px);
  width: 20px;
  height: 36px;
  border-radius: 999px;
  background: linear-gradient(180deg, #e5e7eb 0 50%, #7c2d12 51% 100%);
  animation: miniSpin 1.4s linear infinite;
}
.pulseDot {
  position: absolute;
  left: calc(50% + 72px);
  top: calc(50% - 5px);
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fef08a;
  box-shadow: 0 0 16px #facc15;
  animation: commPulse .7s step-end infinite;
}
@keyframes miniSpin { to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes forceLeft { to { transform: translateY(-14px); } }
@keyframes forceRight { to { transform: translateY(14px); } }
@keyframes fieldFlow { from { transform: translateX(-18px); } to { transform: translateX(18px); } }
@keyframes electronMove { to { transform: translateX(190px); opacity: .15; } }
@keyframes commPulse { 0%, 49% { opacity: 1; } 50%, 100% { opacity: .15; } }



.sandboxCoil.hot {
  border-color: #ef4444 !important;
  box-shadow: 0 0 32px rgba(239,68,68,.35), inset 0 0 18px rgba(255,255,255,.1);
}

/* Fixed Magnet Sandbox: position affects RPM */
.sandboxCoil {
  transition: filter .12s linear, border-color .12s linear;
}
.sandboxCoil.fast {
  animation-name: sandboxSpin, sandboxShake;
  animation-duration: inherit, .075s;
  animation-timing-function: linear, linear;
  animation-iteration-count: infinite, infinite;
}
.sandboxCoil.ultraFast::after {
  content: "";
  position: absolute;
  inset: -14px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(251,191,36,.2), transparent 66%);
  animation: diskBlur .14s linear infinite;
}
.sandboxReadout {
  display: block;
  margin-top: 6px;
  color: #67e8f9;
  font-size: 13px;
}
@keyframes sandboxShake {
  0%, 100% { translate: 0 0; }
  25% { translate: .9px -.6px; }
  50% { translate: -.7px .7px; }
  75% { translate: .6px .8px; }
}



/* Safe rebuilt Magnet Sandbox */
.safeMagnetMode {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 18px;
}
.safeMagnetLabPanel, .safeMagnetControls {
  border: 1px solid rgba(148,163,184,.2);
  background: rgba(15,23,42,.78);
  backdrop-filter: blur(12px);
  border-radius: 28px;
  box-shadow: 0 20px 60px rgba(0,0,0,.24);
  padding: 18px;
}
.safeMagnetLab {
  position: relative;
  min-height: 560px;
  border-radius: 24px;
  overflow: hidden;
  user-select: none;
  touch-action: none;
  background:
    linear-gradient(90deg, rgba(34,211,238,.08) 1px, transparent 1px),
    linear-gradient(rgba(34,211,238,.08) 1px, transparent 1px),
    radial-gradient(circle at center, rgba(14,165,233,.12), transparent 35%),
    linear-gradient(180deg, rgba(15,23,42,.4), rgba(2,6,23,.88));
  background-size: 32px 32px, 32px 32px, auto, auto;
}
.safeField {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.safeField span {
  position: absolute;
  left: 12%;
  right: 12%;
  height: 32px;
  border-top: 2px dashed rgba(103,232,249,.7);
  border-radius: 50%;
  animation: fieldFlow 1.2s linear infinite;
}
.safeField span:nth-child(1) { top: 24%; }
.safeField span:nth-child(2) { top: 34%; }
.safeField span:nth-child(3) { top: 44%; }
.safeField span:nth-child(4) { top: 54%; }
.safeField span:nth-child(5) { top: 64%; }
.safeReadout {
  position: absolute;
  left: 50%;
  top: 18px;
  transform: translateX(-50%);
  z-index: 8;
  padding: 9px 12px;
  border-radius: 999px;
  background: rgba(2,6,23,.72);
  border: 1px solid rgba(103,232,249,.2);
  color: #67e8f9;
  font-weight: 1000;
  font-size: 13px;
}
.safeBattery {
  position: absolute;
  left: 50%;
  bottom: 82px;
  transform: translateX(-50%);
  width: 290px;
  height: 64px;
  border-radius: 999px;
  background: linear-gradient(90deg, #334155, #facc15 18%, #fde68a 50%, #facc15 82%, #334155);
  display: grid;
  place-items: center;
  color: #111827;
  font-weight: 1000;
  box-shadow: 0 18px 36px rgba(0,0,0,.35);
}
.safeSupports {
  position: absolute;
  left: 50%;
  top: 286px;
  width: 360px;
  transform: translateX(-50%);
  display: flex;
  justify-content: space-between;
}
.safeSupports i {
  width: 98px;
  height: 10px;
  border-radius: 999px;
  background: linear-gradient(90deg, #64748b, #e2e8f0, #64748b);
}
.safeCoil {
  position: absolute;
  left: 50%;
  top: 260px;
  transform: translate(-50%, -50%);
  width: 150px;
  height: 150px;
  border: 13px solid #b45309;
  border-left-color: #fed7aa;
  border-right-color: #92400e;
  border-radius: 50%;
  box-shadow: 0 0 34px rgba(251,146,60,.35), inset 0 0 20px rgba(255,255,255,.1);
  z-index: 4;
}
.safeCoil.spinning {
  animation: sandboxSpin linear infinite;
}
.safeCoil.fast {
  animation-name: sandboxSpin, sandboxShake;
  animation-duration: inherit, .075s;
  animation-timing-function: linear, linear;
  animation-iteration-count: infinite, infinite;
}
.safeCoil.ultraFast::after {
  content: "";
  position: absolute;
  inset: -14px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(251,191,36,.22), transparent 66%);
  animation: diskBlur .14s linear infinite;
}
.safeCoil.hot {
  border-color: #ef4444;
  box-shadow: 0 0 32px rgba(239,68,68,.35), inset 0 0 18px rgba(255,255,255,.1);
}
.safeCoilWire {
  position: absolute;
  left: 50%;
  top: -42px;
  width: 10px;
  height: 225px;
  border-radius: 999px;
  transform: translateX(-50%);
  background: linear-gradient(180deg, #fff7ed, #fb923c, #fff7ed);
}
.safeCoilWire.h {
  transform: translateX(-50%) rotate(90deg);
}
.safeMagnet {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 108px;
  height: 126px;
  border-radius: 22px;
  display: grid;
  place-items: center;
  z-index: 5;
  cursor: grab;
  touch-action: none;
  box-shadow: 0 18px 40px rgba(0,0,0,.35), 0 0 30px rgba(255,255,255,.08);
  border: 1px solid rgba(255,255,255,.22);
}
.safeMagnet b { font-size: 42px; }
.safeMagnet small { font-size: 12px; font-weight: 1000; }
.safeMagnet.north { background: linear-gradient(180deg, #fb7185, #b91c1c 60%, #450a0a); }
.safeMagnet.south { background: linear-gradient(180deg, #60a5fa, #1d4ed8 60%, #172554); }
.safeMagnetMeters {
  grid-column: 1 / -1;
}
@keyframes sandboxSpin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}
@keyframes sandboxShake {
  0%, 100% { translate: 0 0; }
  25% { translate: .9px -.6px; }
  50% { translate: -.7px .7px; }
  75% { translate: .6px .8px; }
}
@keyframes diskBlur {
  to { transform: rotate(360deg); }
}



/* Reworked Magnet Sandbox Arena */
.magnetArena {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 18px;
}
.magnetArenaPanel, .magnetArenaControls {
  border: 1px solid rgba(148,163,184,.2);
  background: rgba(15,23,42,.78);
  backdrop-filter: blur(12px);
  border-radius: 28px;
  box-shadow: 0 20px 60px rgba(0,0,0,.24);
  padding: 18px;
}
.magnetArenaLab {
  position: relative;
  min-height: 580px;
  border-radius: 24px;
  overflow: hidden;
  user-select: none;
  touch-action: none;
  background:
    linear-gradient(90deg, rgba(34,211,238,.08) 1px, transparent 1px),
    linear-gradient(rgba(34,211,238,.08) 1px, transparent 1px),
    radial-gradient(circle at center, rgba(14,165,233,.12), transparent 35%),
    linear-gradient(180deg, rgba(15,23,42,.4), rgba(2,6,23,.88));
  background-size: 32px 32px, 32px 32px, auto, auto;
}
.magnetFluxSvg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  filter: drop-shadow(0 0 10px rgba(34,211,238,.28));
}
.fluxPath {
  fill: none;
  stroke: rgba(103,232,249,.82);
  stroke-width: 2.5;
  stroke-dasharray: 12 12;
  animation: fluxMove linear infinite;
}
@keyframes fluxMove {
  to { stroke-dashoffset: -48; }
}
.magnetReadout {
  position: absolute;
  left: 50%;
  top: 16px;
  transform: translateX(-50%);
  z-index: 10;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  width: min(720px, 92%);
}
.magnetReadout b {
  padding: 7px 9px;
  border-radius: 999px;
  background: rgba(2,6,23,.74);
  border: 1px solid rgba(103,232,249,.18);
  color: #67e8f9;
  font-size: 12px;
}
.fieldBridge {
  position: absolute;
  height: 18px;
  transform: translateY(-50%);
  pointer-events: none;
  z-index: 2;
}
.fieldBridge span {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(239,68,68,.35), rgba(103,232,249,.75), rgba(59,130,246,.35));
  box-shadow: 0 0 24px rgba(103,232,249,.45);
  animation: bridgePulse .55s ease-in-out infinite alternate;
}
@keyframes bridgePulse {
  from { transform: scaleY(.8); opacity: .55; }
  to { transform: scaleY(1.25); opacity: 1; }
}
.arenaBattery {
  position: absolute;
  left: 50%;
  bottom: 82px;
  transform: translateX(-50%);
  width: 290px;
  height: 64px;
  border-radius: 999px;
  background: linear-gradient(90deg, #334155, #facc15 18%, #fde68a 50%, #facc15 82%, #334155);
  display: grid;
  place-items: center;
  color: #111827;
  font-weight: 1000;
  box-shadow: 0 18px 36px rgba(0,0,0,.35);
}
.arenaBattery small {
  margin-top: -12px;
  font-size: 11px;
}
.arenaSupports {
  position: absolute;
  left: 50%;
  top: 286px;
  width: 360px;
  transform: translateX(-50%);
  display: flex;
  justify-content: space-between;
}
.arenaSupports i {
  width: 98px;
  height: 10px;
  border-radius: 999px;
  background: linear-gradient(90deg, #64748b, #e2e8f0, #64748b);
}
.arenaCoil {
  position: absolute;
  left: 50%;
  top: 260px;
  transform: translate(-50%, -50%);
  width: 150px;
  height: 150px;
  border: 13px solid #b45309;
  border-left-color: #fed7aa;
  border-right-color: #92400e;
  border-radius: 50%;
  box-shadow: 0 0 34px rgba(251,146,60,.35), inset 0 0 20px rgba(255,255,255,.1);
  z-index: 4;
}
.arenaCoil.spinning { animation: arenaSpin linear infinite; }
.arenaCoil.spinning.reverse { animation-name: arenaSpinReverse; }
.arenaCoil.fast {
  animation-name: arenaSpin, arenaShake;
  animation-duration: inherit, .075s;
  animation-timing-function: linear, linear;
  animation-iteration-count: infinite, infinite;
}
.arenaCoil.ultraFast::after {
  content: "";
  position: absolute;
  inset: -16px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(251,191,36,.23), transparent 66%);
  animation: diskBlur .14s linear infinite;
}
.arenaCoil.hot {
  border-color: #ef4444;
  box-shadow: 0 0 36px rgba(239,68,68,.42), inset 0 0 18px rgba(255,255,255,.1);
}
.arenaWire {
  position: absolute;
  left: 50%;
  top: -42px;
  width: 10px;
  height: 225px;
  border-radius: 999px;
  transform: translateX(-50%);
  background: linear-gradient(180deg, #fff7ed, #fb923c, #fff7ed);
}
.arenaWire.h { transform: translateX(-50%) rotate(90deg); }
.arenaMagnet {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 108px;
  height: 126px;
  border-radius: 22px;
  display: grid;
  place-items: center;
  z-index: 6;
  cursor: grab;
  touch-action: none;
  box-shadow: 0 18px 40px rgba(0,0,0,.35), 0 0 30px rgba(255,255,255,.08);
  border: 1px solid rgba(255,255,255,.22);
}
.arenaMagnet:active { cursor: grabbing; scale: 1.04; }
.arenaMagnet b { font-size: 42px; }
.arenaMagnet small { font-size: 12px; font-weight: 1000; }
.arenaMagnet.north { background: linear-gradient(180deg, #fb7185, #b91c1c 60%, #450a0a); }
.arenaMagnet.south { background: linear-gradient(180deg, #60a5fa, #1d4ed8 60%, #172554); }
.magnetArenaMeters { grid-column: 1 / -1; grid-template-columns: repeat(6, 1fr); }
@keyframes arenaSpin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}
@keyframes arenaSpinReverse {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(-360deg); }
}
@keyframes arenaShake {
  0%, 100% { translate: 0 0; }
  25% { translate: .9px -.6px; }
  50% { translate: -.7px .7px; }
  75% { translate: .6px .8px; }
}



/* Physics correction: magnetic field and current are shown separately */
.magneticPath {
  stroke: rgba(125,211,252,.68);
  stroke-width: 2;
  stroke-dasharray: 10 14;
}
.magneticOnly span {
  background: linear-gradient(90deg, rgba(239,68,68,.18), rgba(125,211,252,.45), rgba(59,130,246,.18)) !important;
  box-shadow: 0 0 18px rgba(125,211,252,.28) !important;
}
}
.arenaCoil:not(.spinning) {
  animation: none !important;
}

@media (max-width: 1250px) {
  .magnetArena { grid-template-columns: 1fr; }
  .magnetArenaMeters { grid-template-columns: repeat(3, 1fr); }
  .safeMagnetMode { grid-template-columns: 1fr; }
  .fixChoices { grid-template-columns: repeat(2, 1fr); }
  .projectGrid { grid-template-columns: repeat(2, 1fr); }
  .fixChoices { grid-template-columns: repeat(2, 1fr); }
  .build { grid-template-columns: 280px minmax(0, 1fr); }
  .magnetMode { grid-template-columns: 1fr; }
  .controls { grid-column: 1 / -1; }
}
@media (max-width: 900px) {
  .errorWorkbench { grid-template-columns: 1fr; }
  .quizMenuGrid { grid-template-columns: 1fr; }
  .scoreBoard { grid-template-columns: 1fr 1fr; }
  .projectHero, .errorHeader, .errorWorkbench { grid-template-columns: 1fr; flex-direction: column; }
  .reportCard { grid-column: span 1; }
  .hero, .build, .learn { grid-template-columns: 1fr; }
  .meters { grid-template-columns: repeat(2, 1fr); }
  .choices { grid-template-columns: 1fr; }
}
@media (max-width: 620px) {
  .magnetArenaMeters { grid-template-columns: 1fr; }
  .fixChoices { grid-template-columns: 1fr; }
  .projectGrid, .fixChoices { grid-template-columns: 1fr; }
  .app { padding: 12px; }
  .bench { min-height: 540px; }
  .batteryPart { width: 210px; }
  .coilPart { width: 118px; height: 118px; }
  .coilWire { height: 188px; top: -35px; }
  .meters { grid-template-columns: 1fr; }
}
/* Sandbox physics clarity upgrade */
.magnetFluxSvg marker path {
  fill: rgba(103,232,249,.92);
}
.fluxLabel {
  fill: rgba(226,232,240,.8);
  font-size: 14px;
  font-weight: 900;
  text-anchor: middle;
  paint-order: stroke;
  stroke: rgba(2,6,23,.86);
  stroke-width: 5px;
}
.fluxPath.magneticPath {
  stroke: rgba(103,232,249,.86);
  stroke-width: 2.2;
  stroke-dasharray: 9 11;
}
.fieldBridge.magneticOnly span::after {
  content: "B alanı";
  position: absolute;
  left: 50%;
  top: -22px;
  transform: translateX(-50%);
  font-size: 11px;
  font-weight: 900;
  color: #cffafe;
  text-shadow: 0 2px 8px rgba(0,0,0,.75);
  white-space: nowrap;
}
.distanceGraph {
  margin-top: 12px;
  padding: 12px;
  border-radius: 18px;
  border: 1px solid rgba(103,232,249,.16);
  background: rgba(2,6,23,.38);
}
.distanceGraph b {
  display: block;
  color: #e0f2fe;
  margin-bottom: 8px;
}
.distanceGraph svg {
  width: 100%;
  height: auto;
  overflow: visible;
}
.distanceGraph .graphGrid {
  fill: none;
  stroke: rgba(148,163,184,.5);
  stroke-width: 2;
}
.distanceGraph .graphCurve {
  fill: none;
  stroke: rgba(103,232,249,.9);
  stroke-width: 4;
  stroke-linecap: round;
}
.distanceGraph circle {
  fill: #fef3c7;
  stroke: rgba(251,191,36,.9);
  stroke-width: 3;
}
.distanceGraph text {
  fill: rgba(226,232,240,.72);
  font-size: 11px;
  font-weight: 800;
}
.distanceGraph small {
  display: block;
  color: #94a3b8;
  line-height: 1.45;
}

`;
