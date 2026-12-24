import {
  ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, ArrowUpDown, ArrowUpRight, Ban, Bath, Bell, BookOpen,
  Bot, Brain, BrickWall, BrushCleaning, Building2, CalendarDays, Camera, ChartColumn,
  ChartNoAxesCombined, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  CircleAlert, CircleCheck, CircleStop, CircleX, ClipboardList, Clock3, Compass,
  CookingPot, CreditCard, Droplet, Droplets, Eye, EyeOff,
  FileSearch, FileText, Files, FolderOpen, Folders, Headphones,
  Hourglass, House, Images, Import, Info, Library, Lightbulb, ListTodo, Lock,
  Map, MapPin, Maximize, MessageCircle, Mic, Minimize, Minus, MoveVertical, NotebookPen, Package,
  PaintRoller, Paperclip, Pencil, Phone, Plus, Printer, ReceiptText,
  RefreshCw, Save, Search, Settings, Signature, Sparkles, Square, SquareCheck, Tags, Target,
  Trash2, TrendingDown, TrendingUp, TriangleAlert, Undo2, Users, Wallet, Warehouse,
  Wrench, X, Zap,
} from 'lucide-react'

const icone = {
  ArrowDown, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUp, ArrowUpDown, ArrowUpRight, Ban, Bath, Bell, BookOpen,
  Bot, Brain, BrickWall, BrushCleaning, Building2, CalendarDays, Camera, ChartColumn,
  ChartNoAxesCombined, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  CircleAlert, CircleCheck, CircleStop, CircleX, ClipboardList, Clock3, Compass,
  CookingPot, CreditCard, Droplet, Droplets, Eye, EyeOff,
  FileSearch, FileText, Files, FolderOpen, Folders, Headphones,
  Hourglass, House, Images, Import, Info, Library, Lightbulb, ListTodo, Lock,
  Map, MapPin, Maximize, MessageCircle, Mic, Minimize, Minus, MoveVertical, NotebookPen, Package,
  PaintRoller, Paperclip, Pencil, Phone, Plus, Printer, ReceiptText,
  RefreshCw, Save, Search, Settings, Signature, Sparkles, Square, SquareCheck, Tags, Target,
  Trash2, TrendingDown, TrendingUp, TriangleAlert, Undo2, Users, Wallet, Warehouse,
  Wrench, X, Zap,
}

export type NomeIcona = keyof typeof icone

/** Le etichette dei pulsanti restano sul controllo, gli stati autonomi hanno una descrizione. */
export function IconaApp({ nome, descrizione }: { nome: NomeIcona; descrizione?: string }) {
  const Icona = icone[nome] ?? Info
  return (
    <Icona className="ao-icona" size="1.1em" strokeWidth={1.8}
      aria-hidden={descrizione ? undefined : true}
      role={descrizione ? 'img' : undefined} aria-label={descrizione} />
  )
}
