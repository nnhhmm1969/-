import {
  Home,
  BookOpen,
  BookMarked,
  NotebookPen,
  Sparkles,
  Search,
  PanelRightClose,
  PanelRightOpen,
  X,
} from 'lucide-react';
import type { SectionId } from '../types';

export interface NavItem {
  id: SectionId;
  label: string;
  icon: typeof Home;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'الصفحة الرئيسية', icon: Home },
  { id: 'quran', label: 'القرآن', icon: BookOpen },
  { id: 'bayan', label: 'البيان', icon: BookMarked },
  { id: 'notes', label: 'الملاحظات', icon: NotebookPen },
  { id: 'ai', label: 'الذكاء', icon: Sparkles },
  { id: 'search', label: 'البحث الذكي', icon: Search },
];

interface SidebarProps {
  activeSection: SectionId;
  onSelectSection: (section: SectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: SectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Right-Side Sidebar (RTL start side) */}
      <aside
        aria-label="القائمة الجانبية"
        className={`fixed top-0 right-0 z-50 h-full lg:sticky lg:top-0 lg:h-screen flex flex-col bg-[#EFE5CE] dark:bg-[#102124] border-l border-[#C8A24E]/60 transition-all duration-200 shrink-0 ${
          mobileOpen ? 'translate-x-0 visible' : 'translate-x-full invisible lg:visible lg:translate-x-0'
        } ${collapsed ? 'lg:w-20' : 'w-72 lg:w-64'}`}
      >
        {/* Ornamental turquoise & gold top strip */}
        <div className="h-2 w-full bg-gradient-to-l from-[#135D66] via-[#278A96] to-[#C8A24E]" />

        {/* Sidebar Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#C8A24E]/35">
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/src/assets/images/mosque_emblem_1796735014726.jpg"
                alt="شعار المسجد"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#C8A24E] shrink-0"
              />
              <span className="font-display-ar font-bold text-lg text-[#132B2E] dark:text-[#F4EBD6] truncate">
                القرآن الكريم
              </span>
            </div>
          )}

          {/* Desktop Collapse Button */}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            className="hidden lg:flex w-10 h-10 rounded-xl items-center justify-center text-[#135D66] dark:text-[#66C4CF] hover:bg-[#135D66]/10 transition-colors cursor-pointer mx-auto"
          >
            {collapsed ? (
              <PanelRightOpen className="w-5 h-5" />
            ) : (
              <PanelRightClose className="w-5 h-5" />
            )}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="إغلاق القائمة"
            className="lg:hidden w-10 h-10 rounded-xl flex items-center justify-center text-[#135D66] dark:text-[#66C4CF] hover:bg-[#135D66]/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Exact 6 Navigation Items in Required Order */}
        <nav className="flex-1 p-3 space-y-2 overflow-y-auto" aria-label="أقسام التطبيق">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl flex items-center gap-3 transition-colors duration-75 cursor-pointer border ${
                  isActive
                    ? 'bg-[#D7ECEE] dark:bg-[#17484F] text-[#0E4A52] dark:text-[#EAF9FA] border-[#4AA1AC]/70 font-semibold shadow-xs'
                    : 'bg-[#F8F3E6]/75 dark:bg-[#14292C]/70 text-[#223638] dark:text-[#DCE6E7] border-[#C8A24E]/45 hover:bg-[#F3E9D2] dark:hover:bg-[#1A3539]'
                } ${collapsed ? 'lg:justify-center lg:px-2' : ''}`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive
                      ? 'text-[#0E5A63] dark:text-[#7CD8E3]'
                      : 'text-[#135D66] dark:text-[#63BBC6]'
                  }`}
                />
                <span
                  className={`text-sm whitespace-nowrap ${
                    collapsed ? 'lg:hidden' : 'block'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Subtle Mosque Ornament Strip */}
        <div className="h-1.5 w-full bg-gradient-to-l from-[#C8A24E] via-[#278A96] to-[#135D66]" />
      </aside>
    </>
  );
}
