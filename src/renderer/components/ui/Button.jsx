import React from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';

const Button = ({
    children,
    variant = 'primary',
    className = '',
    isLoading = false,
    ...props
}) => {
    const baseStyles = "inline-flex items-center justify-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-11 px-8 py-2";

    const variants = {
        primary: "bg-[#5fa5f9] text-white hover:bg-[#3b82f6] shadow-sm",
        secondary: "bg-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-50",
        outline: "border border-gray-200 bg-white hover:bg-gray-50 text-gray-900",
        ghost: "hover:bg-gray-100 text-gray-900",
        link: "text-purple-600 underline-offset-4 hover:underline",
    };

    return (
        <motion.button
            whileHover={{ scale: 1.02, transition: { duration: 0.15 } }}
            whileTap={{ scale: 0.97 }}
            className={`${baseStyles} ${variants[variant]} ${className}`}
            style={{ borderRadius: '0px' }} // Force 0 radius
            disabled={isLoading}
            {...props}
        >
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {children}
        </motion.button>
    );
};

export default Button;
