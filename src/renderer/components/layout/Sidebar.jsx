import React from 'react';
import { LayoutDashboard, Receipt, Package, BarChart3, Settings, Power } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { signOut } from 'firebase/auth';
import { auth } from '../../../db/firebase';

const Sidebar = ({ activeTab, onTabChange }) => {
    const { success } = useToast();

    const handleLogout = async () => {
        try {
            await signOut(auth);
            success('Logged out successfully');
        } catch (error) {
            console.error("Logout Error", error);
        }
    };

    const navItems = [
        { id: 'dashboard', icon: <LayoutDashboard size={24} />, label: 'Dashboard' },
        { id: 'billing', icon: <Receipt size={24} />, label: 'Billing' },
        { id: 'inventory', icon: <Package size={24} />, label: 'Inventory' },
        { id: 'reports', icon: <BarChart3 size={24} />, label: 'Reports' },
        { id: 'settings', icon: <Settings size={24} />, label: 'Settings' },
    ];

    return (
        <>
            {/* === DESKTOP SIDEBAR (hidden on mobile) === */}
            <div className="hidden md:flex h-screen w-20 flex-col items-center bg-white border-r border-gray-200 py-6 shadow-sm z-20 relative">
                {/* Logo */}
                <div className="mb-10 p-2 bg-blue-100 rounded-xl text-blue-600">
                    <div className="w-8 h-8 flex items-center justify-center font-bold text-xl">Q</div>
                </div>

                {/* Navigation Items */}
                <nav className="flex-1 flex flex-col gap-6 w-full px-2">
                    {navItems.map((item) => {
                        const isActive = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => onTabChange(item.id)}
                                className={`group relative flex items-center justify-center w-full p-3 transition-all duration-200 ease-in-out rounded-none
                                    ${isActive
                                        ? 'bg-blue-50 text-blue-600 shadow-sm'
                                        : 'text-gray-400 hover:bg-gray-50 hover:text-gray-600'
                                    }
                                `}
                                title={item.label}
                            >
                                {item.icon}

                                {/* Active Indicator Line */}
                                {isActive && (
                                    <div className="absolute left-0 top-1/2 -translate-y-1/2 h-8 w-1 bg-blue-600 rounded-r-md" />
                                )}

                                {/* Tooltip on Hover */}
                                <div className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
                                    {item.label}
                                </div>
                            </button>
                        );
                    })}
                </nav>

                {/* Logout Button */}
                <div className="mt-auto px-2 w-full">
                    <button
                        onClick={handleLogout}
                        className="flex items-center justify-center w-full p-3 text-red-400 hover:bg-red-50 hover:text-red-500 transition-colors group relative rounded-none"
                        title="Logout"
                    >
                        <Power size={24} />
                        <div className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
                            Logout
                        </div>
                    </button>
                </div>
            </div>

            {/* === MOBILE BOTTOM NAV BAR (hidden on desktop) === */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 shadow-[0_-2px_12px_rgba(0,0,0,0.08)] flex items-stretch justify-around h-16">
                {navItems.map((item) => {
                    // Consider sub-pages as active for the parent nav item
                    const isActive = activeTab === item.id
                        || (item.id === 'billing' && activeTab === 'sales')
                        || (item.id === 'inventory' && activeTab === 'stock-insights');
                    return (
                        <button
                            key={item.id}
                            onClick={() => onTabChange(item.id)}
                            className={`relative flex flex-col items-center justify-center gap-0.5 flex-1 transition-colors
                                ${isActive ? 'text-blue-600' : 'text-gray-400'}
                            `}
                        >
                            {/* Active top indicator */}
                            {isActive && (
                                <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 bg-blue-600 rounded-b-full" />
                            )}
                            <span className={`transition-transform duration-150 ${isActive ? 'scale-110' : 'scale-100'}`}>
                                {React.cloneElement(item.icon, { size: 22 })}
                            </span>
                            <span className="text-[10px] font-semibold">{item.label}</span>
                        </button>
                    );
                })}
                {/* Logout */}
                <button
                    onClick={handleLogout}
                    className="flex flex-col items-center justify-center gap-0.5 flex-1 text-red-400 transition-colors"
                >
                    <Power size={22} />
                    <span className="text-[10px] font-semibold">Logout</span>
                </button>
            </nav>
        </>
    );
};

export default Sidebar;
