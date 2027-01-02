import { Clock, CreditCard, Cloud, KeyRound, LogIn, LogOut, RefreshCw, Check, ChevronLeft, Download, Settings, Trash2, Upload, ArrowLeftRight, ArrowRight, Baby, Banknote, Bell, BellRing, BookOpen, Briefcase, Bus, CalendarClock, Car, CloudOff, Coffee, Droplets, Dumbbell, Ellipsis, Flame, Fuel, Gamepad2, Gift, GraduationCap, Handshake, Heart, HeartPulse, House, Landmark, LayoutDashboard, LifeBuoy, MapPin, PartyPopper, Pause, PawPrint, PiggyBank, Pill, Plane, Plus, Receipt, Repeat, Rocket, Scale, Scissors, Shield, Shirt, ShoppingCart, Siren, Smartphone, Sofa, Sparkles, Sprout, Target, TrendingUp, TriangleAlert, Tv, Umbrella, Users, Utensils, Wifi, Wrench, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const lib: Record<string, LucideIcon> = { Clock, CreditCard, Cloud, KeyRound, LogIn, LogOut, RefreshCw, Check, ChevronLeft, Download, Settings, Trash2, Upload, ArrowLeftRight, ArrowRight, Baby, Banknote, Bell, BellRing, BookOpen, Briefcase, Bus, CalendarClock, Car, CloudOff, Coffee, Droplets, Dumbbell, Ellipsis, Flame, Fuel, Gamepad2, Gift, GraduationCap, Handshake, Heart, HeartPulse, House, Landmark, LayoutDashboard, LifeBuoy, MapPin, PartyPopper, Pause, PawPrint, PiggyBank, Pill, Plane, Plus, Receipt, Repeat, Rocket, Scale, Scissors, Shield, Shirt, ShoppingCart, Siren, Smartphone, Sofa, Sparkles, Sprout, Target, TrendingUp, TriangleAlert, Tv, Umbrella, Users, Utensils, Wifi, Wrench, Zap }
export const icon = (name: string): LucideIcon => lib[name] ?? Sparkles

export const CATEGORY_ICONS = [
  'House', 'ShoppingCart', 'Zap', 'Bus', 'Car', 'Fuel', 'HeartPulse', 'Pill', 'Utensils', 'Coffee', 'Sofa', 'Wrench',
  'Tv', 'Wifi', 'Smartphone', 'Shirt', 'Gamepad2', 'Dumbbell', 'Gift', 'PawPrint', 'Baby', 'GraduationCap', 'Plane', 'Droplets',
  'Landmark', 'Banknote', 'Sparkles', 'Ellipsis',
]
export const GOAL_ICONS = ['Umbrella', 'Plane', 'House', 'Car', 'Sofa', 'GraduationCap', 'Baby', 'Heart', 'Gift', 'Rocket', 'PiggyBank', 'Target']
export const PLACE_ICONS = ['House', 'Briefcase', 'ShoppingCart', 'Heart', 'Dumbbell', 'GraduationCap', 'HeartPulse', 'Utensils', 'Coffee', 'MapPin']
export const COLORS = ['#6d5cff', '#257de0', '#00b894', '#12a150', '#f2a600', '#f47230', '#e5484d', '#d6409f', '#ee7fac', '#9b5de5', '#7c7a92']
export const EMOJIS = ['🦊', '🐱', '🐻', '🐼', '🦁', '🐰', '🐨', '🦄', '🐧', '🌻', '🌙', '⭐']
