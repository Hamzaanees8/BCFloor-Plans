"use client";
import WhitelabelLogo from '@/components/WhitelabelLogo'
import Link from 'next/link'
import React from 'react'
import { useParams } from 'next/navigation'
import { useOrganization } from '@/app/context/OrganizationContext'

function Page() {
    const params = useParams();
    const { organization } = useOrganization();
    const orgSlug = (params?.org_slug as string) || organization?.slug;
    const signupHref = orgSlug ? `/${orgSlug}/signup` : '/agent/signup';

    return (
        <div className='px-[40px] md:px-0 w-full flex justify-center items-start pt-[80px]'>
            <div className='w-[410px] flex flex-col gap-[25px]'>
                <WhitelabelLogo width={180} height={100} />

                <Link href={'#'} className='hidden justify-center items-center bg-[var(--agent-bg-color)] hover:bg-[var(--agent-bg-color)] hover:opacity-90 transition-all duration-200 rounded-[6px] h-[44px] font-[600] text-[20px] text-[white]'>Login with Google</Link>
                <Link href={'/agent/login-user'} className='flex justify-center items-center bg-[#fff] hover:bg-[var(--agent-bg-color)] hover:text-[#fff]  border-[1px] border-[var(--agent-bg-color)] text-[var(--agent-bg-color)] rounded-[6px] h-[44px] font-[600] text-[20px]' style={{ borderColor: 'var(--agent-bg-color)' }}>Continue with Email</Link>
                <div className='flex justify-center'>
                    <Link href="/agent/forget-password" className='w-fit text-[var(--agent-bg-color)] border-b-[1px] leading-[18px] border-[var(--agent-bg-color)] text-[16px] font-[400] text-center' style={{ borderColor: 'var(--agent-bg-color)' }}>Forgot Password</Link>
                </div>
                <div className='flex justify-center items-center gap-1.5 text-[14px]'>
                    <span className='text-[#666]'>Don&apos;t have an account?</span>
                    <Link href={signupHref} className='text-[var(--agent-bg-color)] font-[600] hover:underline'>Sign up</Link>
                </div>
                <p className='text-[10px] text-[#666666] font-[400] mx-auto'>Powered by Tojuco Software {new Date().getFullYear()}</p>
            </div>
        </div>
    )
}

export default Page