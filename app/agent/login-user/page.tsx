'use client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import WhitelabelLogo from '@/components/WhitelabelLogo'
import Link from 'next/link'
import React, { useState } from 'react'
import { login } from './login'
import { toast } from 'sonner'
import { useParams, useRouter } from 'next/navigation'
import { useAppContext } from '@/app/context/AppContext'
import { useOrganization } from '@/app/context/OrganizationContext'
import { cleanDomain, isDefaultDomain, isLocalhostDomain } from '@/lib/config/domains'
import { getAppHostname } from '@/lib/utils'


function LoginUser() {
    const [email, setEmail] = React.useState('')
    const [password, setPassword] = React.useState('')
    const [errors, setErrors] = React.useState<{ email: boolean; password: boolean }>({
        email: false,
        password: false,
    })
    const [isLoading, setIsLoading] = useState(false);
    const [legacySetupState, setLegacySetupState] = useState<{ email: string; message: string; sending: boolean; sent: boolean } | null>(null);
    const { setUserType } = useAppContext();
    const { organization, isOrganizationLoaded } = useOrganization();
    const params = useParams();
    const router = useRouter();
    const orgSlug = (params?.org_slug as string) || organization?.slug;
    const signupHref = orgSlug ? `/${orgSlug}/signup` : '/agent/signup';
    const currentHost = cleanDomain(getAppHostname());
    const requiresOrganization = !isLocalhostDomain(currentHost) && !isDefaultDomain(currentHost);

    const handleLogin = async (e: React.FormEvent) => {

        e.preventDefault();
        const isValidEmail = (email: string) =>
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

        const newErrors = {
            email: email.trim() === '' || !isValidEmail(email),
            password: password.trim() === '',
        };

        setErrors(newErrors)

        const hasError = Object.values(newErrors).some(Boolean)
        if (hasError) return
        const cleanHost = cleanDomain(getAppHostname());
        const isConfiguredDefaultDomain = isDefaultDomain(cleanHost);
        if (!isOrganizationLoaded || (requiresOrganization && !organization)) {
            toast.error('Please wait while this organization is loading.');
            return;
        }
        setIsLoading(true)
        try {
            const currentHostname = getAppHostname();
            console.log('currentHostname', currentHostname, 'cleanHost', cleanHost);
            const response = await login({
                email,
                password,
                role: 'agent',
                organization_id: organization?.org_id,
                domain: !isLocalhostDomain(cleanHost) && !isConfiguredDefaultDomain ? cleanHost : undefined
            });

            console.log('Login successful:', response);
            toast.success('Login successfully')
            localStorage.setItem('token', response.data.token);
            setIsLoading(false)
            const userObj = (response.data as any).user || (response.data as any).agent || response.data;
            const agentType = userObj?.agent_type;
            const responseType = (response.data as any).type;
            const resolvedType = (agentType === 'agent_admin' || agentType === 'assistant' || responseType === 'agent_admin')
                ? 'agent_admin'
                : (responseType || 'agent');
            setUserType(resolvedType)
            localStorage.setItem('userType', resolvedType)
            localStorage.setItem('userInfo', JSON.stringify(userObj));
            const savedRedirect = sessionStorage.getItem('postLoginRedirect');
            sessionStorage.removeItem('postLoginRedirect');
            const targetRoute =
                savedRedirect &&
                savedRedirect.startsWith('/dashboard/') &&
                !savedRedirect.startsWith('//')
                    ? savedRedirect
                    : '/dashboard/calendar';
            router.push(targetRoute);
        } catch (error: unknown) {
            setIsLoading(false)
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
            if (error instanceof Error) {
                console.error(error.message);
                toast.error(error.message)
            }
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
                    organization_id: organization?.org_id,
                    organization_slug: orgSlug,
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
    return (
        <div className='w-full flex justify-center items-start pt-[80px] px-[40px] md:px-0'>
            <form onSubmit={handleLogin} className='w-[400px] flex flex-col gap-[25px]'>
                <WhitelabelLogo width={180} height={100} />
                <Link href={'#'} className='hidden justify-center items-center bg-[var(--agent-bg-color)] hover:bg-[var(--agent-bg-color)] hover:opacity-90 transition-all duration-200 rounded-[6px] h-[42px] font-[600] text-[20px] text-[white]'>Login with Google</Link>
                <div className='flex flex-col gap-[10px]'>
                    <label className={`text-[14px] font-[500] ${errors.email ? 'text-red-500' : ''}`} htmlFor="email">Email Address</label>
                    <Input
                        type='email'
                        id='email'
                        name='email'
                        placeholder='taylor.tayburn@mail.com'
                        className={`h-[42px] border-[2px] border-solid border-[#BBBBBB] rounded-[6px] ${errors.email ? 'border-red-500' : 'border-[#BBBBBB]'}`}
                        value={email}
                        onChange={(e) => {
                            const value = e.target.value.toLowerCase().replace(/[^a-z0-9@._\-+]/g, '');
                            setEmail(value);
                            if (errors.email && value.trim() !== '') {
                                setErrors(prev => ({ ...prev, email: false }))
                            }
                        }}
                    />
                    {errors.email && (
                        <span className="text-red-500 text-sm">Enter a valid email</span>
                    )}
                </div>
                <div className='flex flex-col gap-[10px]'>
                    <label
                        className={`text-[14px] font-[500] ${errors.password ? 'text-red-500' : ''}`}
                        htmlFor="password">Password</label>
                    <PasswordInput
                        id='password'
                        name='password'
                        placeholder='********'
                        className={`h-[42px] border-[2px] border-solid border-[#BBBBBB] rounded-[6px] ${errors.password ? 'border-red-500' : 'border-[#BBBBBB]'}`}
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value)
                            if (errors.password && e.target.value.trim() !== '') {
                                setErrors(prev => ({ ...prev, password: false }))
                            }
                        }}
                    />
                </div>
                {legacySetupState && (
                    <div className='rounded-[6px] border border-emerald-200 bg-emerald-50 p-3.5 text-[13px] text-emerald-900 space-y-2'>
                        <p className='font-[500]'>Upgraded Portal Account Detected</p>
                        <p className='text-[12px] text-emerald-800'>{legacySetupState.message}</p>
                        {legacySetupState.sent ? (
                            <p className='text-[12px] font-[600] text-emerald-700'>Setup link sent to {legacySetupState.email}! Setting your password will sign you straight in.</p>
                        ) : (
                            <Button
                                type='button'
                                onClick={handleSendSetupLink}
                                disabled={legacySetupState.sending}
                                className='w-full h-[36px] text-[13px] bg-emerald-600 hover:bg-emerald-700 text-white'
                            >
                                {legacySetupState.sending ? 'Sending link...' : 'Email me a 1-click password setup link'}
                            </Button>
                        )}
                    </div>
                )}
                <Button
                    type='submit'
                    disabled={isLoading || !isOrganizationLoaded || (requiresOrganization && !organization)}
                    className={`flex justify-center items-center ${isLoading ? 'bg-[var(--agent-bg-color)]' : 'bg-[#fff]'} hover:bg-[var(--agent-bg-color)] hover:text-[#fff] border-[1px] border-[var(--agent-bg-color)] text-[var(--agent-bg-color)] transition-all duration-200 rounded-[6px] h-[42px] font-[600] text-[20px]`}
                    style={{ borderColor: 'var(--agent-bg-color)', color: isLoading ? '#fff' : undefined }}>
                    {isLoading ? (
                        <div role="status">
                            <svg
                                aria-hidden="true"
                                className="w-[28px] h-[28px] text-gray-600 animate-spin fill-[#fff]"
                                viewBox="0 0 100 101"
                                fill="none"
                                xmlns="http://www.w3.org/2000/svg"
                            >
                                <path
                                    d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
                                    fill="currentColor"
                                />
                                <path
                                    d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
                                    fill="currentFill"
                                />
                            </svg>
                            <span className="sr-only">Loading...</span>
                        </div>
                    ) : (
                        "Login"
                    )}
                </Button>
                <div className='flex justify-center'>
                    <Link href="/agent/forget-password" className='w-fit text-[var(--agent-bg-color)] border-b-[1px] leading-[18px] border-[var(--agent-bg-color)] text-[16px] font-[400] text-center' style={{ borderColor: 'var(--agent-bg-color)' }}>Forgot Password</Link>
                </div>
                <div className='flex justify-center items-center gap-1.5 text-[14px]'>
                    <span className='text-[#666]'>Don&apos;t have an account?</span>
                    <Link href={signupHref} className='text-[var(--agent-bg-color)] font-[600] hover:underline'>Sign up</Link>
                </div>
                <p className='text-[10px] text-[#666666] font-[400] mx-auto'>Powered by Tojuco Software {new Date().getFullYear()}</p>
            </form>
        </div>
    )
}

export default LoginUser