import {
  BookOpen, Droplets, FlaskConical, Globe, Heart, Landmark, Leaf, Lightbulb, MessageCircle, Music, Palette,
  Recycle, Rocket, Smile, Sparkles, Star, Sun, TreePine, Users, Utensils, Zap, type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  BookOpen, Droplets, FlaskConical, Globe, Heart, Landmark, Leaf, Lightbulb, MessageCircle, Music, Palette,
  Recycle, Rocket, Smile, Sparkles, Star, Sun, TreePine, Users, Utensils, Zap,
};

export default function IconGlyph({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const C = MAP[name] ?? Sparkles;
  return <C size={size} strokeWidth={2.4} className={className} aria-hidden />;
}
