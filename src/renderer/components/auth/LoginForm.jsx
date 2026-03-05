import React, { useState, useEffect } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../../db/firebase';
import { useToast } from '../../context/ToastContext';
import Input from '../ui/Input';
import Button from '../ui/Button';
import { User, X, Check } from 'lucide-react';

const LoginForm = ({ onSwitch, onForgotPassword }) => {
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [savedUser, setSavedUser] = useState(null);
    const { success, error: toastError } = useToast();

    // Check for saved user on mount
    useEffect(() => {
        const saved = localStorage.getItem('qm_remembered_user');
        if (saved) {
            try {
                const parsed = JSON.parse(atob(saved)); // Simple decoding
                setSavedUser(parsed);
                setEmail(parsed.email);
                setPassword(parsed.password);
            } catch (e) {
                console.error("Failed to parse saved user", e);
                localStorage.removeItem('qm_remembered_user');
            }
        }
    }, []);

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();
        setLoading(true);

        try {
            await signInWithEmailAndPassword(auth, email, password);

            // Handle Remember Me
            if (rememberMe) {
                const data = btoa(JSON.stringify({ email, password })); // Simple encoding
                localStorage.setItem('qm_remembered_user', data);
            }

            success(`Welcome back!`);
            // App.jsx will handle redirection via onAuthStateChanged
        } catch (err) {
            console.error("Login error:", err);
            const errorMessage = err.message.replace('Firebase: ', '');
            toastError(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    const handleRemoveSavedUser = (e) => {
        e.stopPropagation();
        localStorage.removeItem('qm_remembered_user');
        setSavedUser(null);
        setEmail('');
        setPassword('');
    };

    if (savedUser) {
        return (
            <div className="space-y-6">
                <div className="text-center">
                    <h2 className="text-2xl font-bold text-gray-900">Welcome back!</h2>
                    <p className="mt-2 text-sm text-gray-600">
                        One-click login enabled
                    </p>
                </div>

                <div className="relative group cursor-pointer" onClick={() => handleSubmit(null)}>
                    <div className="flex items-center p-4 border-2 border-purple-100 rounded-xl bg-purple-50 hover:bg-purple-100 transition-colors shadow-sm">
                        <div className="h-12 w-12 rounded-full bg-purple-200 flex items-center justify-center text-purple-600">
                            <User size={24} />
                        </div>
                        <div className="ml-4 flex-1">
                            <p className="text-sm font-medium text-gray-900">{savedUser.email}</p>
                            <p className="text-xs text-gray-500">Tap to login</p>
                        </div>

                        {loading ? (
                            <div className="animate-spin h-5 w-5 border-2 border-purple-500 rounded-full border-t-transparent"></div>
                        ) : (
                            <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center text-purple-600 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity">
                                <Check size={16} />
                            </div>
                        )}
                    </div>

                    <button
                        onClick={handleRemoveSavedUser}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600 transition-colors"
                        title="Remove account"
                    >
                        <X size={14} />
                    </button>
                </div>

                <div className="text-center">
                    <button
                        onClick={() => {
                            setSavedUser(null);
                            setEmail('');
                            setPassword('');
                        }}
                        className="text-sm font-medium text-gray-500 hover:text-gray-700 underline"
                    >
                        Login with a different account
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="text-center">
                <h2 className="text-2xl font-bold text-gray-900">Sign in to your account</h2>
                <p className="mt-2 text-sm text-gray-600">
                    Welcome back! Please enter your details.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">

                <div className="space-y-5">
                    <Input
                        id="email"
                        type="email"
                        label="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                    <div className="space-y-1">
                        <Input
                            id="password"
                            type="password"
                            label="Password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                        <div className="flex justify-between items-center pt-2">
                            <label className="flex items-center space-x-2 cursor-pointer group">
                                <div className="relative">
                                    <input
                                        type="checkbox"
                                        checked={rememberMe}
                                        onChange={(e) => setRememberMe(e.target.checked)}
                                        className="peer sr-only"
                                    />
                                    <div className="w-4 h-4 border-2 border-gray-300 rounded transition-colors peer-checked:bg-purple-600 peer-checked:border-purple-600"></div>
                                    <Check size={12} className="absolute top-0.5 left-0.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" />
                                </div>
                                <span className="text-sm text-gray-600 group-hover:text-gray-800">Remember me</span>
                            </label>

                            <button
                                type="button"
                                onClick={onForgotPassword}
                                className="text-sm font-medium text-purple-600 hover:text-purple-500"
                            >
                                Forgot password?
                            </button>
                        </div>
                    </div>
                </div>

                <Button type="submit" className="w-full" isLoading={loading}>
                    Sign in
                </Button>
            </form>

            <div className="text-center text-sm">
                <span className="text-gray-500">Don't have an account yet? </span>
                <button
                    onClick={() => onSwitch('register')}
                    className="font-medium text-purple-600 hover:text-purple-500"
                >
                    Contact us
                </button>
            </div>
        </div>
    );
};

export default LoginForm;
