import { ChevronLeft, ChevronRight } from "lucide-react";

export type ShellNavItem = {
  href: string;
  label: string;
};

export const primaryNavItems: ShellNavItem[] = [
  { href: "/dashboard", label: "Belgeler" },
  { href: "/templates", label: "Şablonlar" },
  { href: "/envelopes/new", label: "Yeni zarf" },
  { href: "/settings", label: "Ayarlar" },
];

export const ChevronLeftIcon = ChevronLeft;

export const ChevronRightIcon = ChevronRight;
