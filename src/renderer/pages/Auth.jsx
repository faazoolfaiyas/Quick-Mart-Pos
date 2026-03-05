import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import LoginForm from '../components/auth/LoginForm';
import RegisterForm from '../components/auth/RegisterForm';
import RecoverForm from '../components/auth/RecoverForm';
import {
    ShoppingCart, Wifi, WifiOff,
    Apple, Banana, Milk, Carrot, Croissant, Beef,
    Candy, Coffee, Cookie, Fish, Grape, IceCream,
    Pizza, Sandwich, Utensils, Wine
} from 'lucide-react';

const Auth = () => {
    const [view, setView] = useState('login'); // login | register | recover
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [showTempText, setShowTempText] = useState(false);
    const [isHovering, setIsHovering] = useState(false);

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);
            setShowTempText(true);
            setTimeout(() => setShowTempText(false), 3000);
        };
        const handleOffline = () => {
            setIsOnline(false);
            setShowTempText(false);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    const showStatusText = !isOnline || showTempText || isHovering;

    // Decoration elements for the background (dots/particles)
    // Supermarket Rain Icons with Colors (2D Vector Style)
    const ITEMS = [
        { Icon: Apple, color: "#ef4444" },      // Red
        { Icon: Banana, color: "#facc15" },     // Yellow
        { Icon: Carrot, color: "#f97316" },     // Orange
        { Icon: Milk, color: "#3b82f6" },       // Blue
        { Icon: Croissant, color: "#d97706" },  // Brown
        { Icon: Beef, color: "#b91c1c" },       // Dark Red
        { Icon: Candy, color: "#ec4899" },      // Pink
        { Icon: Coffee, color: "#78350f" },     // Dark Brown
        { Icon: Cookie, color: "#d97706" },     // Brown
        { Icon: Fish, color: "#06b6d4" },       // Cyan
        { Icon: Grape, color: "#9333ea" },      // Purple
        { Icon: IceCream, color: "#f472b6" },   // Pink
        { Icon: Pizza, color: "#f59e0b" },      // Orange
        { Icon: Sandwich, color: "#a3e635" },   // Lime
        { Icon: Wine, color: "#9f1239" },       // Rose
    ];

    // Generate falling particles
    const particles = Array.from({ length: 35 }).map((_, i) => {
        const item = ITEMS[Math.floor(Math.random() * ITEMS.length)];
        return {
            id: i,
            Icon: item.Icon,
            color: item.color,
            x: Math.random() * 100,
            delay: Math.random() * 5,
            duration: 10 + Math.random() * 10, // Even slower fall (10-20s)
            size: Math.random() * 20 + 24, // Larger (24-44px)
            rotation: Math.random() * 360,
        };
    });

    // Zoom animations
    const variants = {
        initial: (custom) => ({
            opacity: 0,
            scale: custom === 'login' ? 1.05 : 0.95
        }),
        animate: { opacity: 1, scale: 1 },
        exit: (custom) => ({
            opacity: 0,
            scale: custom === 'login' ? 0.95 : 1.05
        })
    };

    return (
        <div className="min-h-screen w-full bg-[#f3f4f6] flex items-center justify-center p-4 relative overflow-hidden">
            {/* Network Indicator */}
            <div
                className={`absolute top-4 left-4 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-colors duration-300 cursor-default ${isOnline ? 'bg-white/80 text-green-700 shadow-sm backdrop-blur-sm' : 'bg-red-100 text-red-700'}`}
                onMouseEnter={() => setIsHovering(true)}
                onMouseLeave={() => setIsHovering(false)}
            >
                {isOnline ? <Wifi size={16} /> : <WifiOff size={16} />}
                <AnimatePresence>
                    {showStatusText && (
                        <motion.span
                            initial={{ width: 0, opacity: 0 }}
                            animate={{ width: "auto", opacity: 1 }}
                            exit={{ width: 0, opacity: 0 }}
                            transition={{ duration: 0.3, ease: "easeInOut" }}
                            className="overflow-hidden whitespace-nowrap"
                        >
                            {isOnline ? 'Online' : 'Offline'}
                        </motion.span>
                    )}
                </AnimatePresence>
            </div>

            {/* Background Rain */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {particles.map((p) => (
                    <motion.div
                        key={p.id}
                        initial={{ y: -100, opacity: 0, rotate: p.rotation }}
                        animate={{
                            y: '120vh',
                            opacity: [0, 0.6, 0.6, 0], // Higher opacity for colored items
                            rotate: p.rotation + 360
                        }}
                        transition={{
                            duration: p.duration,
                            repeat: Infinity,
                            ease: "linear",
                            delay: p.delay
                        }}
                        style={{
                            left: `${p.x}%`,
                            position: 'absolute',
                            top: -50
                        }}
                    >
                        <p.Icon
                            size={p.size}
                            color={p.color}
                            fill={p.color}
                            fillOpacity={0.2}
                            strokeWidth={1.5}
                        />
                    </motion.div>
                ))}
            </div>

            {/* Main Card - Box Style (0 radius) */}
            <motion.div
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                    layout: { type: "spring", stiffness: 300, damping: 30 },
                    default: { duration: 0.4, type: "spring", bounce: 0.25 }
                }}
                className="w-full max-w-md bg-white shadow-2xl overflow-hidden relative z-10"
                style={{ borderRadius: '0px' }} // Force 0 radius
            >
                {/* Logo Section */}
                <div className="pt-8 pb-2 flex justify-center">
                    <div className="flex items-center gap-2 text-2xl font-bold text-gray-900">
                        <div
                            className="bg-gradient-to-tr from-blue-500 to-purple-600 p-2 text-white"
                            style={{ borderRadius: '0px' }}
                        >
                            <ShoppingCart size={24} />
                        </div>
                        <span>Quick Mart</span>
                    </div>
                </div>

                {/* Content Section */}
                <div className="p-8 pt-6">
                    <AnimatePresence mode="wait" custom={view}>
                        <motion.div
                            key={view}
                            custom={view}
                            variants={variants}
                            initial="initial"
                            animate="animate"
                            exit="exit"
                            transition={{ duration: 0.3 }}
                        >
                            {view === 'login' && (
                                <LoginForm
                                    onSwitch={setView}
                                    onForgotPassword={() => setView('recover')}
                                />
                            )}
                            {view === 'register' && (
                                <RegisterForm onSwitch={setView} />
                            )}
                            {view === 'recover' && (
                                <RecoverForm onSwitch={setView} />
                            )}
                        </motion.div>
                    </AnimatePresence>
                </div>
            </motion.div>

            {/* Footer Links */}
            <div className="absolute bottom-6 flex gap-6 text-xs text-gray-500">
                <a href="#" className="hover:text-gray-900">Documentation</a>
                <a href="#" className="hover:text-gray-900">Terms</a>
                <a href="#" className="hover:text-gray-900">Privacy</a>
                <span>© Quick Mart</span>
            </div>
        </div>
    );
};

export default Auth;
