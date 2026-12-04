'use client';

import { createContext, useContext, useState, useEffect, ReactNode, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useOrganization } from '@/app/context/OrganizationContext';
import { cleanDomain, isLocalhostDomain } from '@/lib/config/domains';
import { getAppHostname } from '@/lib/utils';

export interface PublicBookNowOrganization {
    id: number;
    uuid: string;
    name: string;
    slug: string;
}

interface BookNowOrgContextType {
    orgSlug: string | null;
    setSelectedOrgSlug: (slug: string | null) => void;
    isOrgLocked: boolean;
    organizations: PublicBookNowOrganization[];
    isLoadingOrgs: boolean;
    selectedOrg: PublicBookNowOrganization | null;
}

const BookNowOrgContext = createContext<BookNowOrgContextType>({
    orgSlug: null,
    setSelectedOrgSlug: () => {},
    isOrgLocked: false,
    organizations: [],
    isLoadingOrgs: false,
    selectedOrg: null,
});

export const BookNowOrgProvider = ({
    children,
    orgSlug: propOrgSlug,
}: {
    children: ReactNode;
    orgSlug: string | null;
}) => {
    const searchParams = useSearchParams();
    const searchParamsSlug = searchParams?.get('slug') || null;
    const { organization } = useOrganization();

    const hostname = typeof window !== 'undefined' ? cleanDomain(getAppHostname()) : '';
    const whitelabelSlug = (!isLocalhostDomain(hostname) && organization?.slug) ? organization.slug : null;

    const lockedSlug = whitelabelSlug || propOrgSlug || searchParamsSlug || null;
    const isOrgLocked = Boolean(lockedSlug);

    const [selectedOrgSlug, setSelectedOrgSlug] = useState<string | null>(null);
    const [organizations, setOrganizations] = useState<PublicBookNowOrganization[]>([]);
    const [isLoadingOrgs, setIsLoadingOrgs] = useState<boolean>(false);

    useEffect(() => {
        if (whitelabelSlug) return;

        let isCancelled = false;
        const fetchOrgs = async () => {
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
                console.error('Failed to load organizations for book-now:', err);
            } finally {
                if (!isCancelled) {
                    setIsLoadingOrgs(false);
                }
            }
        };

        fetchOrgs();
        return () => {
            isCancelled = true;
        };
    }, [whitelabelSlug]);

    const orgSlug = lockedSlug || selectedOrgSlug || null;

    const selectedOrg = useMemo<PublicBookNowOrganization | null>(() => {
        if (whitelabelSlug && organization) {
            return {
                id: organization.org_id,
                uuid: organization.uuid,
                name: organization.name || organization.from_name || organization.slug,
                slug: organization.slug,
            };
        }
        if (!orgSlug) return null;
        return organizations.find((o) => o.slug === orgSlug) || null;
    }, [whitelabelSlug, organization, orgSlug, organizations]);

    return (
        <BookNowOrgContext.Provider
            value={{
                orgSlug,
                setSelectedOrgSlug,
                isOrgLocked,
                organizations,
                isLoadingOrgs,
                selectedOrg,
            }}
        >
            {children}
        </BookNowOrgContext.Provider>
    );
};

export const useBookNowOrg = () => useContext(BookNowOrgContext);
