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
        <div className="h-screen w-20 flex flex-col items-center bg-white border-r border-gray-200 py-6 shadow-sm z-20 relative">
            {/* Logo Placeholder or App Icon */}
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

                            {/* Active Indicator Line (Optional Style) */}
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
    );
};

export default Sidebar;
