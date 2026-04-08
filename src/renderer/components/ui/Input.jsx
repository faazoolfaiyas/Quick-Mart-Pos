import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const Input = ({ label, id, type = 'text', error, hideToggle = false, ...props }) => {
    const [showPassword, setShowPassword] = useState(false);
    const isPassword = type === 'password';
    const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

    return (
        <div className="relative group">
            <input
                id={id}
                type={inputType}
                placeholder=" "
                className={`
          peer block w-full px-4 py-3 text-gray-900 bg-transparent border 
          appearance-none focus:outline-none focus:ring-0
          transition-all duration-200
          ${error
                        ? 'border-red-500 focus:border-red-500 focus:shadow-[0_0_0_3px_rgba(239,68,68,0.12)]'
                        : 'border-gray-300 focus:border-purple-600 focus:shadow-[0_0_0_3px_rgba(147,51,234,0.10)]'
                    }
          border-opacity-100
          ${isPassword ? 'pr-12' : ''}
          ${props.className || ''} 
        `}
                style={{ borderRadius: '0px' }} // Force 0 radius
                {...props}
            />
            {label && (
                <label
                    htmlFor={id}
                    className={`
            absolute text-gray-500 duration-300 transform -translate-y-4 scale-75 top-2 z-10 origin-[0] bg-white px-2
            peer-focus:px-2 peer-focus:text-purple-600
            peer-placeholder-shown:scale-100 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:top-1/2
            peer-focus:top-2 peer-focus:scale-75 peer-focus:-translate-y-4
            left-2 pointer-events-none
            ${error ? 'text-red-500 peer-focus:text-red-500' : ''}
          `}
                >
                    {label}
                </label>
            )}

            {isPassword && !hideToggle && (
                <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none"
                >
                    {showPassword ? (
                        <EyeOff className="h-5 w-5" />
                    ) : (
                        <Eye className="h-5 w-5" />
                    )}
                </button>
            )}

            {error && (
                <span className="text-xs text-red-500 mt-1 block">{error}</span>
            )}
        </div>
    );
};

export default Input;
