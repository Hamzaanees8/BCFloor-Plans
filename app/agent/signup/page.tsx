'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import WhitelabelLogo from '@/components/WhitelabelLogo';
import { agentSignup } from '@/app/agent/login-user/login';
import { useOrganization } from '@/app/context/OrganizationContext';

interface PublicOrganization {
  id: number;
  uuid: string;
  name: string;
  slug: string;
}

export default function AgentSignupPage() {
  const router = useRouter();
  const { organization, isOrganizationLoaded } = useOrganization();

  const [organizations, setOrganizations] = useState<PublicOrganization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [isLoadingOrgs, setIsLoadingOrgs] = useState(true);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // If accessed on a whitelabel domain, redirect to the whitelabel signup URL
  useEffect(() => {
    if (isOrganizationLoaded && organization?.slug) {
      router.replace(`/${organization.slug}/signup`);
    }
  }, [isOrganizationLoaded, organization, router]);

  useEffect(() => {
    if (isOrganizationLoaded && organization?.slug) return;

    let isCancelled = false;
    const fetchOrganizations = async () => {
      try {
        setIsLoadingOrgs(true);
        const baseUrl = (
          process.env.NEXT_PUBLIC_API_URL || 'https://api-stage.bcfloorplans.com'
        ).replace(/\/api\/?$/, '');
        const res = await fetch(`${baseUrl}/api/public/organizations`, {
          cache: 'no-store',
        });
        if (isCancelled) return;
        if (res.ok) {
          const json = await res.json();
          setOrganizations(Array.isArray(json?.data) ? json.data : []);
        }
      } catch (err) {
        console.error('Failed to load organizations for signup:', err);
      } finally {
        if (!isCancelled) {
          setIsLoadingOrgs(false);
        }
      }
    };

    fetchOrganizations();
    return () => {
      isCancelled = true;
    };
  }, [isOrganizationLoaded, organization]);

  const validate = () => {
    const errs: Record<string, string> = {};

    if (!firstName.trim()) {
      errs.firstName = 'First name is required';
    }
    if (!lastName.trim()) {
      errs.lastName = 'Last name is required';
    }
    if (!selectedOrgId) {
      errs.organization = 'Please select an organization';
    }

    const isValidEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
    if (!email.trim() || !isValidEmail(email)) {
      errs.email = 'Enter a valid email address';
    }

    if (!password || password.length < 8) {
      errs.password = 'Password must be at least 8 characters';
    }

    if (password !== passwordConfirmation) {
      errs.passwordConfirmation = 'Passwords do not match';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const selectedOrg = organizations.find((o) => o.id.toString() === selectedOrgId);
    setIsSubmitting(true);
    try {
      await agentSignup({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim().toLowerCase(),
        password,
        password_confirmation: passwordConfirmation,
        organization_id: Number(selectedOrgId),
        organization_slug: selectedOrg?.slug,
      });

      toast.success('Account created successfully! Please log in.');
      router.push('/agent/login-user');
    } catch (err: unknown) {
      if (err instanceof Error) {
        toast.error(err.message);
      } else {
        toast.error('Signup failed. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full flex justify-center items-start pt-[60px] pb-[80px] px-[20px] md:px-0">
      <form onSubmit={handleSignup} className="w-full max-w-[440px] flex flex-col gap-[20px]">
        <WhitelabelLogo width={180} height={100} />

        <div className="text-center flex flex-col gap-1">
          <h1 className="text-[22px] font-[600] text-[#222222]">
            Create Agent Account
          </h1>
        </div>

        {/* First & Last Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              className={`text-[13px] font-[500] ${errors.firstName ? 'text-red-500' : 'text-[#333]'}`}
              htmlFor="firstName"
            >
              First Name *
            </label>
            <Input
              id="firstName"
              name="firstName"
              placeholder="Taylor"
              className={`h-[42px] border-[2px] rounded-[6px] ${errors.firstName ? 'border-red-500' : 'border-[#BBBBBB]'}`}
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                if (errors.firstName) setErrors((prev) => ({ ...prev, firstName: '' }));
              }}
            />
            {errors.firstName && <span className="text-red-500 text-xs">{errors.firstName}</span>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              className={`text-[13px] font-[500] ${errors.lastName ? 'text-red-500' : 'text-[#333]'}`}
              htmlFor="lastName"
            >
              Last Name *
            </label>
            <Input
              id="lastName"
              name="lastName"
              placeholder="Tayburn"
              className={`h-[42px] border-[2px] rounded-[6px] ${errors.lastName ? 'border-red-500' : 'border-[#BBBBBB]'}`}
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                if (errors.lastName) setErrors((prev) => ({ ...prev, lastName: '' }));
              }}
            />
            {errors.lastName && <span className="text-red-500 text-xs">{errors.lastName}</span>}
          </div>
        </div>

        {/* Organization */}
        <div className="flex flex-col gap-1.5">
          <label
            className={`text-[13px] font-[500] ${errors.organization ? 'text-red-500' : 'text-[#333]'}`}
          >
            Organization *
          </label>
          <Select
            value={selectedOrgId}
            onValueChange={(val) => {
              setSelectedOrgId(val);
              if (errors.organization) setErrors((prev) => ({ ...prev, organization: '' }));
            }}
            disabled={isLoadingOrgs}
          >
            <SelectTrigger
              className={`h-[42px] border-[2px] rounded-[6px] ${errors.organization ? 'border-red-500' : 'border-[#BBBBBB]'}`}
            >
              <SelectValue
                placeholder={isLoadingOrgs ? 'Loading organizations...' : 'Select Organization'}
              />
            </SelectTrigger>
            <SelectContent>
              {organizations.map((org) => (
                <SelectItem key={org.id} value={org.id.toString()}>
                  {org.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.organization && <span className="text-red-500 text-xs">{errors.organization}</span>}
        </div>

        {/* Email */}
        <div className="flex flex-col gap-1.5">
          <label
            className={`text-[13px] font-[500] ${errors.email ? 'text-red-500' : 'text-[#333]'}`}
            htmlFor="email"
          >
            Email Address *
          </label>
          <Input
            type="email"
            id="email"
            name="email"
            placeholder="taylor.tayburn@mail.com"
            className={`h-[42px] border-[2px] rounded-[6px] ${errors.email ? 'border-red-500' : 'border-[#BBBBBB]'}`}
            value={email}
            onChange={(e) => {
              const val = e.target.value.toLowerCase().replace(/[^a-z0-9@._\-+]/g, '');
              setEmail(val);
              if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
            }}
          />
          {errors.email && <span className="text-red-500 text-xs">{errors.email}</span>}
        </div>

        {/* Password */}
        <div className="flex flex-col gap-1.5">
          <label
            className={`text-[13px] font-[500] ${errors.password ? 'text-red-500' : 'text-[#333]'}`}
            htmlFor="password"
          >
            Password *
          </label>
          <PasswordInput
            id="password"
            name="password"
            placeholder="Min. 8 characters"
            className={`h-[42px] border-[2px] rounded-[6px] ${errors.password ? 'border-red-500' : 'border-[#BBBBBB]'}`}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
            }}
          />
          {errors.password && <span className="text-red-500 text-xs">{errors.password}</span>}
        </div>

        {/* Confirm Password */}
        <div className="flex flex-col gap-1.5">
          <label
            className={`text-[13px] font-[500] ${errors.passwordConfirmation ? 'text-red-500' : 'text-[#333]'}`}
            htmlFor="passwordConfirmation"
          >
            Confirm Password *
          </label>
          <PasswordInput
            id="passwordConfirmation"
            name="passwordConfirmation"
            placeholder="Re-enter password"
            className={`h-[42px] border-[2px] rounded-[6px] ${errors.passwordConfirmation ? 'border-red-500' : 'border-[#BBBBBB]'}`}
            value={passwordConfirmation}
            onChange={(e) => {
              setPasswordConfirmation(e.target.value);
              if (errors.passwordConfirmation) {
                setErrors((prev) => ({ ...prev, passwordConfirmation: '' }));
              }
            }}
          />
          {errors.passwordConfirmation && (
            <span className="text-red-500 text-xs">{errors.passwordConfirmation}</span>
          )}
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex justify-center items-center bg-[var(--agent-bg-color)] hover:opacity-90 transition-all duration-200 rounded-[6px] h-[44px] font-[600] text-[18px] text-white mt-2"
        >
          {isSubmitting ? 'Creating Account...' : 'Create Account'}
        </Button>

        {/* Switch to login */}
        <div className="flex justify-center items-center gap-1.5 text-[14px]">
          <span className="text-[#666]">Already have an account?</span>
          <Link href="/agent/login-user" className="text-[var(--agent-bg-color)] font-[600] hover:underline">
            Log in
          </Link>
        </div>

        <p className="text-[10px] text-[#666666] font-[400] mx-auto mt-2">
          Powered by Tojuco Software {new Date().getFullYear()}
        </p>
      </form>
    </div>
  );
}
