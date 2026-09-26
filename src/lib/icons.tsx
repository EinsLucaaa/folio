import {
  Activity, Bell, Book, BookOpen, Box, Bug, Clock, Cloud, Code, Cog, Compass, Container, Copy, Cpu, Database, Download, Eye, FileText, Flag, Gauge, GitBranch, Globe, HardDrive, Heart, History, House,
  Image as ImageIcon, Info, Key, KeyRound, Layers, LifeBuoy, Link as LinkIcon, Lock, Mail, Map as MapIcon, Network, Package, Palette, Plug, Puzzle, Rocket, Rss, ScrollText, Search, Server, Settings, Share2, Shield, ShieldCheck,
  SlidersHorizontal, Sparkles, Star, Terminal, Upload, Users, Webhook, Wrench, Zap, CircleHelp, type LucideIcon,
} from "lucide-react";

/** The icon names `icon` in frontmatter and `_meta.json` accept. An emoji works too. */
export const ICONS: Record<string, LucideIcon> = {
  activity: Activity, bell: Bell, book: Book, "book-open": BookOpen, box: Box, bug: Bug, clock: Clock, cloud: Cloud, code: Code, cog: Cog, compass: Compass, container: Container, copy: Copy, cpu: Cpu, database: Database,
  download: Download, eye: Eye, "file-text": FileText, flag: Flag, gauge: Gauge, "git-branch": GitBranch, globe: Globe, "hard-drive": HardDrive, heart: Heart, help: CircleHelp, history: History, home: House, image: ImageIcon, info: Info,
  key: Key, "key-round": KeyRound, layers: Layers, "life-buoy": LifeBuoy, link: LinkIcon, lock: Lock, mail: Mail, map: MapIcon, network: Network, package: Package, palette: Palette, plug: Plug, puzzle: Puzzle, rocket: Rocket,
  rss: Rss, "scroll-text": ScrollText, search: Search, server: Server, settings: Settings, share: Share2, shield: Shield, "shield-check": ShieldCheck, sliders: SlidersHorizontal, sparkles: Sparkles, star: Star,
  terminal: Terminal, upload: Upload, users: Users, webhook: Webhook, wrench: Wrench, zap: Zap,
};

const isEmoji = (value: string) => /\p{Extended_Pictographic}/u.test(value) && [...value].length <= 4;

/** A lucide icon by name, or an emoji. Anything else renders nothing. */
export function NavIcon({ name, className = "size-4" }: { name: string | null | undefined; className?: string }) {
  if (!name) return null;
  const Icon = ICONS[name.toLowerCase()];
  if (Icon) return <Icon className={className} aria-hidden />;
  if (isEmoji(name)) return <span className="inline-flex w-4 justify-center text-[13px] leading-none" aria-hidden>{name}</span>;
  return null;
}
