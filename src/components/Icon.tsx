// Icons: Lucide (lucide.dev), one stroke set so every screen matches.
// Screens use <Icon name="…" />; the names below map to Lucide icons.

import {
  Banknote,
  Camera,
  ChartColumn,
  TrendingUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  Clock,
  Columns3,
  Flame,
  Footprints,
  Heart,
  House,
  LogOut,
  MapPin,
  Menu,
  Minus,
  Pause,
  Pencil,
  Phone,
  Plus,
  QrCode,
  ReceiptText,
  RotateCcw,
  ScanLine,
  Search,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Star,
  Store,
  Tag,
  Timer,
  Trash2,
  Users,
  UtensilsCrossed,
  Volume2,
  WifiOff,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

const L: Record<string, LucideIcon> = {
  back: ChevronLeft,
  next: ChevronRight,
  close: X,
  wifi: WifiOff,
  plus: Plus,
  minus: Minus,
  check: Check,
  bag: ShoppingBag,
  receipt: ReceiptText,
  queue: Columns3,
  filter: SlidersHorizontal,
  search: Search,
  scan: ScanLine,
  home: House,
  menu: UtensilsCrossed,
  chart: ChartColumn,
  trend: TrendingUp,
  people: Users,
  phone: Phone,
  walk: Footprints,
  cash: Banknote,
  momo: Smartphone,
  bolt: Zap,
  clock: Clock,
  pin: MapPin,
  share: Share2,
  edit: Pencil,
  trash: Trash2,
  up: ChevronUp,
  down: ChevronDown,
  help: CircleHelp,
  logout: LogOut,
  store: Store,
  pause: Pause,
  camera: Camera,
  star: Star,
  sound: Volume2,
  heart: Heart,
  tag: Tag,
  flame: Flame,
  timer: Timer,
  qr: QrCode,
  repeat: RotateCcw,
  burger: Menu,
};

export function Icon({ name, size = 22, stroke = 2.2, className, filled }: { name: string; size?: number; stroke?: number; className?: string; filled?: boolean }) {
  if (name === "whatsapp") {
    // Lucide has no brand logos; a simple chat-bubble mark in the same stroke style.
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
        <path d="M4 20l1.3-4A8 8 0 1 1 8 18.8Z" />
        <path d="M9 9.5c.3 2.4 2.2 4.4 4.6 4.9l1.1-1.2 1.8.8c-.2 1-1 1.7-2 1.7-3.6 0-6.5-2.9-6.5-6.5 0-1 .7-1.8 1.7-2l.8 1.8Z" />
      </svg>
    );
  }
  const C = L[name] ?? CircleHelp;
  return <C size={size} strokeWidth={stroke} className={className} fill={filled ? "currentColor" : "none"} aria-hidden />;
}
