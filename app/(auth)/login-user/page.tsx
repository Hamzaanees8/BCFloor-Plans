'use client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import WhitelabelLogo from '@/components/WhitelabelLogo'
import Link from 'next/link'
import React, { useState } from 'react'
import { login } from './login'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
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
    const router = useRouter();
    const { setUserType } = useAppContext()
    const { organization, isOrganizationLoaded } = useOrganization()
    const currentHost = cleanDomain(getAppHostname());
    const requiresOrganization = !isLocalhostDomain(currentHost) && !isDefaultDomain(currentHost);

    const handleLogin = async (e: React.FormEvent) => {

        e.preventDefault();
        const isValidEmail = (email: string) =>
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

        const newErrors = {
            email: email.trim() === '' || !isValidEmail(email),
            password: password.trim() === '' || password.length < 6,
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
            const response = await login({
                email,
                password,
                role: 'admin',
                organization_id: organization?.org_id,
                domain: !isLocalhostDomain(cleanHost) && !isConfiguredDefaultDomain ? cleanHost : undefined
            });

            console.log('Login successful:', response);
            toast.success('Login successfully')
            localStorage.setItem('token', response.data.token);
            setIsLoading(false)
            const userObj = response.data.user as any;
            const agentType = userObj?.agent_type;
            const resolvedType = response.data.type === 'user'
                ? 'admin'
                : (agentType === 'agent_admin' || agentType === 'assistant' || response.data.type === 'agent_admin' ? 'agent_admin' : response.data.type);
            setUserType(resolvedType);
            localStorage.setItem('userType', resolvedType);
            localStorage.setItem('userInfo', JSON.stringify(response.data.user));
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
            if (error instanceof Error) {
                setIsLoading(false)
                console.error(error.message);
                toast.error(error.message)
            }
            setIsLoading(false)
        }
    };
    return (
        <div className='w-full flex justify-center items-start pt-[80px] px-[40px] md:px-0'>
            <form onSubmit={handleLogin} className='w-[400px] flex flex-col gap-[25px]'>
                <WhitelabelLogo width={220} height={120} />
                <Link href={'#'} className='hidden justify-center items-center bg-[var(--admin-bg-color,#4290E9)] hover:bg-[var(--admin-bg-color,#4290E9)] hover:opacity-90 transition-all duration-200 rounded-[6px] h-[42px] font-[600] text-[20px] text-[white]'>Login with Google</Link>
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
                <Button
                    type='submit'
                    disabled={isLoading || !isOrganizationLoaded || (requiresOrganization && !organization)}
                    className={`flex justify-center items-center ${isLoading ? 'bg-[var(--admin-bg-color,#4290E9)]' : 'bg-[#fff]'}  hover:bg-[var(--admin-bg-color,#4290E9)] hover:text-[#fff] border-[1px] border-[var(--admin-bg-color,#4290E9)] text-[var(--admin-bg-color,#4290E9)] transition-all duration-200 rounded-[6px] h-[42px] font-[600] text-[20px]`}
                    style={{ borderColor: 'var(--admin-bg-color, #4290E9)', color: isLoading ? '#fff' : undefined }}>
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
                    <Link href="/forget-password" className='w-fit text-[var(--admin-bg-color,#4290E9)] border-b-[1px] leading-[18px] border-[var(--admin-bg-color,#4290E9)] text-[16px] font-[400] text-center' style={{ borderColor: 'var(--admin-bg-color, #4290E9)' }}>Forgot Password</Link>
                </div>
                <p className='text-[10px] text-[#666666] font-[400] mx-auto'>Powered by Tojuco Software {new Date().getFullYear()}</p>
            </form>
        </div>
    )
}

export default LoginUser