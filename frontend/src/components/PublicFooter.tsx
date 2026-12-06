import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import type { PublicSiteContentResponse } from '../services/publicContent';
import { PUBLIC_PRIMARY_NAVIGATION } from '../app/config/publicNavigation';

const linkClass = 'text-sm text-[var(--hb-public-footer-muted)] transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6c445]';

export function PublicFooter({ siteContent }: { siteContent: PublicSiteContentResponse | null | undefined }) {
  const footer = siteContent?.footer;
  return (
    <footer className="hb-public-footer relative z-10">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-14 lg:px-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,1fr))] lg:gap-10">
          <div className="min-w-0">
            <Link to="/" aria-label="HumanityBridge SS home" className="hb-public-footer-brand inline-flex w-fit rounded-sm focus-visible:outline">
              <BrandLogo className="h-[50px] w-[150px] sm:h-[56px] sm:w-[168px]" />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-[#d5dfd6]">
              {footer?.description || 'Public website information is being configured.'}
            </p>
            <div className="mt-5 space-y-1.5 text-xs leading-5 text-[#bdcbbf]">
              {footer?.officeRegion && <p>{footer.officeRegion}</p>}
              {footer?.telephone && (
                <a className="block underline decoration-white/30 underline-offset-2 hover:text-white" href={`tel:${footer.telephone.replace(/[^+\d]/g, '')}`}>
                  {footer.telephone}
                </a>
              )}
              {footer?.contactEmail && (
                <a className="block underline decoration-white/30 underline-offset-2 hover:text-white" href={`mailto:${footer.contactEmail}`}>
                  {footer.contactEmail}
                </a>
              )}
              {footer?.website && (
                <a className="block underline decoration-white/30 underline-offset-2 hover:text-white" href={footer.website} target="_blank" rel="noreferrer">
                  {footer.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </a>
              )}
              {footer?.safeguardingEmail && (
                <a className="block underline decoration-white/30 underline-offset-2 hover:text-white" href={`mailto:${footer.safeguardingEmail}`}>
                  Safeguarding: {footer.safeguardingEmail}
                </a>
              )}
              {footer?.socialLinks.map((social) => (
                <a key={social.url} className="mr-3 inline-block underline decoration-white/30 underline-offset-2 hover:text-white"
                  href={social.url} target="_blank" rel="noreferrer">
                  {social.label}
                </a>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">Explore</h2>
            <ul className="mt-4 space-y-3">
              {PUBLIC_PRIMARY_NAVIGATION.slice(0, 4).map((item) => (
                <li key={item.to}><Link to={item.to} className={linkClass}>{item.label}</Link></li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">Organisation</h2>
            <ul className="mt-4 space-y-3">
              <li><Link to="/about" className={linkClass}>About Us</Link></li>
              <li><Link to="/mission" className={linkClass}>Mission and Vision</Link></li>
              <li><Link to="/volunteer" className={linkClass}>Volunteer</Link></li>
              <li><Link to="/partnerships" className={linkClass}>Partnerships</Link></li>
              <li><Link to="/contact" className={linkClass}>Contact</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">Governance</h2>
            <ul className="mt-4 space-y-3">
              <li><Link to="/policies/privacy" className={linkClass}>Privacy Policy</Link></li>
              <li><Link to="/policies/terms" className={linkClass}>Terms and Conditions</Link></li>
              <li><Link to="/policies/safeguarding" className={linkClass}>Safeguarding Policy</Link></li>
              <li><Link to="/policies/transparency" className={linkClass}>Donation Transparency</Link></li>
              <li><Link to="/faq" className={linkClass}>FAQs</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-white/15 pt-5 text-xs text-[#bdcbbf] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getUTCFullYear()} HumanityBridge SS.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/policies/safeguarding" className={linkClass}>Report a Safeguarding Concern</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
