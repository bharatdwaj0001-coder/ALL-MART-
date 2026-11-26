import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Grid,
  Home,
  Package,
  Search,
  ShoppingCart,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveTab =
  | 'marketplace'
  | 'compare'
  | 'orders'
  | 'distributor'
  | 'support'
  | 'admin'
  | 'account';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenCart: () => void;
  onFocusSearch: () => void;
  onJumpCategories: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  onOpenCart,
  onFocusSearch,
  onJumpCategories,
}) => {
  const { dbUser, cart, notifications, signInWithGoogle, markNotificationsRead } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const isAdmin = dbUser?.role === 'admin';

  const navItems: Array<{ id: ActiveTab; label: string; visible: boolean }> = [
    { id: 'marketplace', label: 'Marketplace', visible: true },
    { id: 'compare', label: 'Compare Prices', visible: true },
    { id: 'orders', label: 'Orders', visible: true },
    { id: 'distributor', label: 'Distributor Portal', visible: true },
    { id: 'support', label: 'Support', visible: true },
    { id: 'admin', label: 'Admin Console', visible: isAdmin },
  ];

  const handleToggleNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && unreadCount > 0) {
      markNotificationsRead().catch(() => {});
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Logo */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => onSelectTab('marketplace')}
            aria-label="ALL MART Home"
            className="whitespace-nowrap shrink-0 flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[#DC2626]"
          >
            <img
              src="/assets/aistudio/All_Mart_Premium_Retail_Logo_97a86669.png"
              alt="ALL MART — Shop Smart, Save More"
              className="h-10 sm:h-11 w-auto object-contain"
            />
          </motion.button>

          {/* Zone 2: Clean single-line text nav links with animated active indicator */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium h-full">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`relative h-full flex items-center transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-[#18181B] font-semibold' : 'text-neutral-600 hover:text-[#18181B]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <motion.span
                        layoutId="navbar-active-indicator"
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute bottom-0 inset-x-0 h-0.5 bg-[#DC2626]"
                      />
                    )}
                  </button>
                );
              })}
          </nav>

          {/* Zone 3: Primary Action Cluster */}
          <div className="flex items-center gap-3 shrink-0 relative">
            <PWAInstallButton variant="compact" />
            {dbUser && (
              <div className="relative">
                <button
                  type="button"
                  onClick={handleToggleNotif}
                  aria-label="Notifications"
                  className="p-2.5 text-neutral-700 hover:text-[#18181B] hover:bg-neutral-100 rounded-lg transition-colors relative"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <motion.span
                      initial={{ scale: 0.6 }}
                      animate={{ scale: 1 }}
                      className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 bg-[#DC2626] text-white text-[10px] font-semibold rounded-full flex items-center justify-center tabular-nums"
                    >
                      {unreadCount}
                    </motion.span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute right-0 mt-2 w-80 bg-white border border-neutral-200 rounded-xl shadow-lg z-50 overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#18181B]">Notifications</span>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs text-neutral-500 hover:text-[#18181B]"
                        >
                          Close
                        </button>
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100">
                        {notifications.length === 0 ? (
                          <p className="p-4 text-xs text-neutral-500">No notifications yet.</p>
                        ) : (
                          notifications.map((n) => (
                            <div key={n.id} className="p-3.5 text-left">
                              <p className="text-xs font-semibold text-[#18181B]">{n.title}</p>
                              <p className="text-xs text-neutral-600 mt-0.5">{n.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onOpenCart}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#18181B] bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Cart</span>
              <motion.span
                key={cart.itemCount}
                initial={{ scale: 1.25 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.18 }}
                className="font-mono-nums text-xs font-semibold text-[#DC2626]"
              >
                {cart.itemCount}
              </motion.span>
            </motion.button>

            {dbUser ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onSelectTab('account')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#18181B] hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Account
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => signInWithGoogle()}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </motion.button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-sm border-t border-neutral-200 h-14 px-2 flex items-center justify-around"
      >
        <button
          type="button"
          onClick={() => onSelectTab('marketplace')}
          className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            activeTab === 'marketplace' ? 'text-[#DC2626]' : 'text-neutral-600'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={onJumpCategories}
          className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium text-neutral-600"
        >
          <Grid className="w-4 h-4" />
          <span>Categories</span>
        </button>
        <button
          type="button"
          onClick={onFocusSearch}
          className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium text-neutral-600"
        >
          <Search className="w-4 h-4" />
          <span>Search</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            activeTab === 'orders' ? 'text-[#DC2626]' : 'text-neutral-600'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Orders</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('account')}
          className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
            activeTab === 'account' ? 'text-[#DC2626]' : 'text-neutral-600'
          }`}
        >
          <UserIcon className="w-4 h-4" />
          <span>Account</span>
        </button>
      </nav>
    </>
  );
};
