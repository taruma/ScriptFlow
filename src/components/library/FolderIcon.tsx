import {
  BookOpen,
  Bookmark,
  Box,
  Camera,
  Clapperboard,
  Compass,
  Eye,
  Feather,
  Film,
  Flame,
  Folder,
  FolderCode,
  FolderGit2,
  FolderHeart,
  FolderKanban,
  FolderOpen,
  Ghost,
  Globe,
  Heart,
  Image,
  Layers,
  Mic,
  Music,
  Palette,
  Scissors,
  Sparkles,
  Star,
  Video,
  Volume2,
  WandSparkles,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  DEFAULT_FOLDER_COLOR,
  DEFAULT_FOLDER_ICON,
  getFolderColorOption,
  type FolderColorId,
  type FolderIconId,
} from '../../ui/scriptLibraryView.ts';

const FOLDER_ICON_COMPONENTS: Record<FolderIconId, LucideIcon> = {
  folder: Folder,
  'folder-heart': FolderHeart,
  'folder-kanban': FolderKanban,
  'folder-code': FolderCode,
  'folder-git': FolderGit2,
  film: Film,
  clapperboard: Clapperboard,
  camera: Camera,
  video: Video,
  scissors: Scissors,
  sparkles: Sparkles,
  wand: WandSparkles,
  layers: Layers,
  image: Image,
  palette: Palette,
  music: Music,
  mic: Mic,
  volume: Volume2,
  'book-open': BookOpen,
  feather: Feather,
  star: Star,
  heart: Heart,
  bookmark: Bookmark,
  flame: Flame,
  zap: Zap,
  compass: Compass,
  globe: Globe,
  ghost: Ghost,
  eye: Eye,
  box: Box,
};

export interface FolderIconProps {
  iconId?: FolderIconId;
  colorId?: FolderColorId;
  open?: boolean;
  active?: boolean;
  inheritColor?: boolean;
  className?: string;
}

export function FolderIcon({
  iconId = DEFAULT_FOLDER_ICON,
  colorId = DEFAULT_FOLDER_COLOR,
  open = false,
  active = false,
  inheritColor = false,
  className = 'h-3.5 w-3.5 shrink-0',
}: FolderIconProps) {
  const IconComponent =
    open && iconId === 'folder'
      ? FolderOpen
      : (FOLDER_ICON_COMPONENTS[iconId] ?? Folder);

  let colorClass = '';
  if (!inheritColor) {
    if (colorId === 'default') {
      colorClass = active ? 'text-text-main' : 'text-text-faint';
    } else {
      colorClass = getFolderColorOption(colorId).textClass;
    }
  }

  return <IconComponent aria-hidden="true" className={`${className} ${colorClass}`.trim()} />;
}
