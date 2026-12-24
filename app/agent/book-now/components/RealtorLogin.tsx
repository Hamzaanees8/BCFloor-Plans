"use client";

import * as React from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { useAppContext } from "@/app/context/AppContext";
import { useOrganization } from "@/app/context/OrganizationContext";
import { useBookNowOrg } from "../context/BookNowOrgContext";
import { agentLogin, agentSignup, fetchOrganizationsForBookNow } from "../book-now";
import { cleanDomain, isLocalhostDomain } from "@/lib/config/domains";
import { getAppHostname } from "@/lib/utils";
import { X } from "lucide-react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

// Utility function to decode JWT token
function decodeJWT(token: string) {
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map((c) => {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    } catch (error) {
        console.error('Failed to decode JWT:', error);
        return null;
    }
}



interface RealtorSignInModalProps {
    open: boolean;
    setOpen: (value: boolean) => void;
    accentColor?: string;
    description?: string;
}

export const RealtorSignInModal: React.FC<RealtorSignInModalProps> = ({ open, setOpen, accentColor = '#4290E9', description }) => {
    const [mode, setMode] = React.useState<"login" | "signup">("login");

    // Shared States
    const [isLoading, setIsLoading] = React.useState(false);
    const [legacySetupState, setLegacySetupState] = React.useState<{ email: string; message: string; sending: boolean; sent: boolean } | null>(null);
    const { setUserType } = useAppContext();
    const { organization } = useOrganization();
    const { orgSlug, selectedOrg, isOrgLocked, organizations: bookNowOrgs } = useBookNowOrg();

    // Login/Signup States
    const [email, setEmail] = React.useState("");
    const [password, setPassword] = React.useState("");
    const [confirmPassword, setConfirmPassword] = React.useState("");
    const [firstName, setFirstName] = React.useState("");
    const [lastName, setLastName] = React.useState("");
    const [organizations, setOrganizations] = React.useState<any[]>([]);
    const [selectedOrgId, setSelectedOrgId] = React.useState<string>("");
    const hasResolvedOrganization = !!organization || isOrgLocked;

    React.useEffect(() => {
        if (selectedOrg?.id && !selectedOrgId) {
            setSelectedOrgId(selectedOrg.id.toString());
        }
    }, [selectedOrg, selectedOrgId]);

    React.useEffect(() => {
        if (mode === "signup" && !hasResolvedOrganization) {
            if (bookNowOrgs.length > 0) {
                setOrganizations(bookNowOrgs);
            } else {
                fetchOrganizationsForBookNow().then((data) => {
                    setOrganizations(Array.isArray(data) ? data : []);
                });
            }
        }
    }, [mode, hasResolvedOrganization, bookNowOrgs]);

    const validateEmail = (email: string) => {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!email.trim() || !validateEmail(email)) {
            toast.error("Please enter a valid email");
            return;
        }

        if (!password.trim()) {
            toast.error("Please enter your password");
            return;
        }

        setIsLoading(true);
        try {
            const currentHostname = getAppHostname();
            const cleanHost = cleanDomain(currentHostname);

            const response = await agentLogin(
                email,
                password,
                organization?.org_id || selectedOrg?.id,
                !isLocalhostDomain(cleanHost) ? cleanHost : undefined,
                orgSlug
            );
            const token = response?.data?.token || response?.token;
            let user = response?.data?.user || response?.user;

            if (!user && response?.data?.agent) {
                user = response.data.agent;
            }
            if (!user && response?.agent) {
                user = response.agent;
            }
            if (!user && response?.data) {
                if (response.data.uuid || response.data.email) {
                    user = response.data;
                }
            }


            // If no user found, try to decode from JWT token
            if (!user && token) {
                const decodedToken = decodeJWT(token);
                if (decodedToken) {
                    user = decodedToken;
                }
            }

            if (token) {
                localStorage.setItem("token", token);
                if (user) {
                    localStorage.setItem("userInfo", JSON.stringify(user));
                } else {
                    console.warn("No user object found in response or JWT");
                }
                toast.success("Login successful!");
                setUserType("agent");
                localStorage.setItem("userType", "agent");

                // Dispatch custom event to notify other components
                window.dispatchEvent(new Event('agentLogin'));

                setOpen(false);
                // Reset form
                setEmail("");
                setPassword("");
            } else {
                toast.error("Login failed. Please try again.");
            }
        } catch (error: unknown) {
            const typedErr = error as Error & { code?: string; email?: string };
            if (typedErr?.code === 'LEGACY_PASSWORD_SETUP_REQUIRED' || typedErr?.code === 'LEGACY_FIRST_LOGIN_FAILED') {
                setLegacySetupState({
                    email: typedErr.email || email.trim(),
                    message: typedErr.message,
                    sending: false,
                    sent: false,
                });
                return;
            }
            const message = error instanceof Error ? error.message : "Login failed";
            console.error("Login error:", error);
            toast.error(message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSendSetupLink = async () => {
        if (!legacySetupState) return;
        setLegacySetupState(prev => prev ? { ...prev, sending: true } : null);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    email: legacySetupState.email,
                    role: 'agent',
                    organization_id: organization?.org_id || selectedOrg?.id,
                    organization_slug: orgSlug || undefined,
                }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json.message || 'Could not send setup link.');
            setLegacySetupState(prev => prev ? { ...prev, sending: false, sent: true } : null);
            toast.success('Setup link sent! Check your inbox.');
        } catch (err: any) {
            setLegacySetupState(prev => prev ? { ...prev, sending: false } : null);
            toast.error(err.message || 'Failed to send setup link.');
        }
    };

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!firstName.trim() || !lastName.trim()) {
            toast.error("Please enter your name");
            return;
        }

        if (!email.trim() || !validateEmail(email)) {
            toast.error("Please enter a valid email");
            return;
        }

        if (!password.trim() || password.length < 6) {
            toast.error("Password must be at least 6 characters");
            return;
        }

        if (password !== confirmPassword) {
            toast.error("Passwords do not match");
            return;
        }

        setIsLoading(true);
        try {
            const chosenOrg = organizations.find((o) => o.id.toString() === selectedOrgId);
            const resolvedOrgId = organization?.org_id
                ? Number(organization.org_id)
                : (isOrgLocked && selectedOrg?.id)
                    ? Number(selectedOrg.id)
                    : (selectedOrgId ? Number(selectedOrgId) : undefined);

            await agentSignup({
                first_name: firstName,
                last_name: lastName,
                email,
                password,
                password_confirmation: confirmPassword,
                organization_id: resolvedOrgId,
                organization_slug: organization?.slug || (isOrgLocked ? orgSlug || undefined : chosenOrg?.slug || orgSlug || undefined),
            });

            toast.success("Account created successfully! Please log in to continue.");
            setPassword("");
            setConfirmPassword("");
            setFirstName("");
            setLastName("");
            setMode("login");
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Signup failed";
            console.error("Signup error:", error);
            toast.error(message);
        } finally {
            setIsLoading(false);
        }
    };

    const closeModal = () => {
        setOpen(false);
        setEmail("");
        setPassword("");
        setConfirmPassword("");
        setFirstName("");
        setLastName("");
    };
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="w-[320px] md:w-[450px] rounded-[8px] p-4 md:p-6 gap-[10px] font-alexandria overflow-y-auto [&>button]:hidden">
                <DialogHeader>
                    <DialogTitle className={`flex items-center uppercase justify-between text-[18px] font-[600]`} style={{ color: accentColor }}>
                        {mode === "login" ? "Agent Login" : "Agent Signup"}
                        <button
                            type="button"
                            onClick={closeModal}
                            className="border-none !shadow-none bg-transparent"
                        >
                            <X className="!w-[20px] !h-[20px] cursor-pointer text-[#7D7D7D]" />
                        </button>
                    </DialogTitle>
                    {description && (
                        <p className="text-[14px] text-gray-500 text-left mt-2 normal-case font-normal">{description}</p>
                    )}
                    <hr className="w-full h-[1px] text-[#BBBBBB]" />
                </DialogHeader>

                <div className="w-full">
                    {/* Tabs */}
                    <div className="flex justify-center space-x-4 mb-4">
                        <button
                            type="button"
                            className={`px-3 py-1 w-[50%] rounded-md font-medium transition-all ${mode === "login"
                                ? "text-white"
                                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                }`}
                            style={mode === "login" ? { backgroundColor: accentColor } : undefined}
                            onClick={() => {
                                setMode("login");
                                setEmail("");
                                setPassword("");
                                setConfirmPassword("");
                                setFirstName("");
                                setLastName("");
                            }}
                        >
                            Login
                        </button>
                        <button
                            type="button"
                            className={`px-3 py-1 w-[50%] rounded-md font-medium transition-all ${mode === "signup"
                                ? "text-white"
                                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                }`}
                            style={mode === "signup" ? { backgroundColor: accentColor } : undefined}
                            onClick={() => {
                                setMode("signup");
                                setEmail("");
                                setPassword("");
                                setConfirmPassword("");
                                setFirstName("");
                                setLastName("");
                            }}
                        >
                            Signup
                        </button>
                    </div>

                    {/* LOGIN FORM */}
                    {mode === "login" && (
                        <form onSubmit={handleLogin} className="space-y-4">
                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-normal text-[#666666]">
                                    Email <span className="text-red-500">*</span>
                                </label>
                                <Input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="agent@example.com"
                                    className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-normal text-[#666666]">
                                    Password <span className="text-red-500">*</span>
                                </label>
                                <PasswordInput
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                />
                            </div>

                            {legacySetupState && (
                                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-2">
                                    <p className="font-semibold">Upgraded Portal Account Detected</p>
                                    <p className="text-emerald-800">{legacySetupState.message}</p>
                                    {legacySetupState.sent ? (
                                        <p className="font-semibold text-emerald-700">Setup link sent to {legacySetupState.email}! Setting your password will sign you straight in.</p>
                                    ) : (
                                        <Button
                                            type="button"
                                            onClick={handleSendSetupLink}
                                            disabled={legacySetupState.sending}
                                            className="w-full h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                        >
                                            {legacySetupState.sending ? "Sending link..." : "Email me a 1-click password setup link"}
                                        </Button>
                                    )}
                                </div>
                            )}

                            <div className="flex gap-2 mt-6">
                                <Button
                                    type="submit"
                                    disabled={isLoading}
                                    className="w-full text-white hover:opacity-90"
                                    style={{ backgroundColor: accentColor }}
                                >
                                    {isLoading ? "Logging in..." : "Login"}
                                </Button>
                            </div>

                            <div className="text-center mt-4">
                                <p className="text-[14px] text-[#666666]">
                                    Don&apos;t have an account?{" "}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMode("signup");
                                            setEmail("");
                                            setPassword("");
                                        }}
                                        className="font-[600] hover:underline"
                                        style={{ color: accentColor }}
                                    >
                                        Sign up
                                    </button>
                                </p>
                            </div>
                        </form>
                    )}

                    {/* SIGNUP FORM */}
                    {mode === "signup" && (
                        <form onSubmit={handleSignup} className="space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-normal text-[#666666]">
                                        First Name <span className="text-red-500">*</span>
                                    </label>
                                    <Input
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        placeholder="John"
                                        className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                    />
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-normal text-[#666666]">
                                        Last Name <span className="text-red-500">*</span>
                                    </label>
                                    <Input
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        placeholder="Doe"
                                        className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                    />
                                </div>
                            </div>

                            {!hasResolvedOrganization && (
                                <div className="flex flex-col gap-2">
                                    <label className="text-sm font-normal text-[#666666]">
                                        Organization
                                    </label>
                                    <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
                                        <SelectTrigger className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]">
                                            <SelectValue placeholder="Select Organization" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {organizations.map((org) => (
                                                <SelectItem key={org.id} value={org.id.toString()}>
                                                    {org.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-normal text-[#666666]">
                                    Email <span className="text-red-500">*</span>
                                </label>
                                <Input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="agent@example.com"
                                    className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-normal text-[#666666]">
                                    Password <span className="text-red-500">*</span>
                                </label>
                                <PasswordInput
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                />
                            </div>

                            <div className="flex flex-col gap-2">
                                <label className="text-sm font-normal text-[#666666]">
                                    Confirm Password <span className="text-red-500">*</span>
                                </label>
                                <PasswordInput
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="h-[42px] bg-[#EEEEEE] border-[1px] border-[#BBBBBB]"
                                />
                            </div>

                            <div className="flex gap-2 mt-6">
                                <Button
                                    type="submit"
                                    disabled={isLoading}
                                    className="w-full text-white hover:opacity-90"
                                    style={{ backgroundColor: accentColor }}
                                >
                                    {isLoading ? "Signing up..." : "Sign up"}
                                </Button>
                            </div>

                            <div className="text-center mt-4">
                                <p className="text-[14px] text-[#666666]">
                                    Already have an account?{" "}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMode("login");
                                            setEmail("");
                                            setPassword("");
                                            setConfirmPassword("");
                                            setFirstName("");
                                            setLastName("");
                                        }}
                                        className="font-[600] hover:underline"
                                        style={{ color: accentColor }}
                                    >
                                        Login
                                    </button>
                                </p>
                            </div>
                        </form>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};
