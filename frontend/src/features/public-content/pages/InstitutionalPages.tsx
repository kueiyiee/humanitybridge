import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import kueiPortrait from '../../../assets/images/Kuei Poch Kuei.jpg';
import paulPortrait from '../../../assets/images/Paul Ruot Bayoch Gtaluak.jpg';

export function AboutUsPage() {
  return (
    <div className="hb-about-page mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:px-10 lg:py-16">
      <div className="hb-about-intro">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="hb-about-logo-frame">
            <BrandLogo className="h-[50px] w-[150px] shrink-0 sm:h-[56px] sm:w-[168px]" />
          </div>
          <div>
            <p className="hb-about-eyebrow">
              Who We Are
            </p>
            <h1 className="hb-about-title">
              About HumanityBridge SS
            </h1>
          </div>
        </div>
        <p className="hb-about-lead">
          HumanityBridge SS is a humanitarian storytelling, community assistance, and social-impact technology platform
          built to connect vulnerable communities with compassionate supporters while rigorously protecting dignity,
          consent, and financial integrity.
        </p>
      </div>

      <section className="hb-about-history" aria-labelledby="about-beginning-heading">
        <div className="hb-about-history-copy">
          <p className="hb-about-history-eyebrow">
            Our Beginning · A Gift Rooted in Service
          </p>
          <h2 id="about-beginning-heading" className="hb-about-history-title">
            A technology gift in recognition of community service.
          </h2>
          <p className="hb-about-history-paragraph">
            HumanityBridge SS began as a personal gift from <strong className="hb-about-person-name">Kuei Poch Kuei</strong>,
            a fourth-year Computer Science student at Dilla University, to <strong className="hb-about-person-name">Paul Ruot Bayoch Gtaluak</strong>.
            The gift was conceived in recognition of Paul's sustained dedication to serving the community and his commitment
            to listening to people, understanding the challenges they face, identifying those in need and documenting their circumstances.
          </p>
          <p className="hb-about-history-paragraph">
            On Monday, 16 November 2026, at 2:55 p.m., Kuei communicated the initiative to Paul and presented HumanityBridge SS
            as a gift intended to help organise, strengthen and facilitate this important work. The platform provides a
            structured way to register people in need, document their circumstances, organise cases and connect them with
            well-wishers, individuals and organisations willing to contribute.
          </p>
          <p className="hb-about-history-paragraph">
            At its heart, HumanityBridge SS is more than a technology project. It is a practical tool created to support a
            service-driven vision: listening to the community, documenting genuine needs and connecting people who need
            assistance with those willing to provide it.
          </p>
          <div className="hb-about-people">
            <div className="hb-about-person">
              <img src={kueiPortrait} alt="Portrait of Kuei Poch Kuei" loading="lazy" decoding="async" />
              <div className="hb-about-person-copy">
                <p className="hb-about-person-label">Initiated and gifted by</p>
                <p className="hb-about-person-name">Kuei Poch Kuei</p>
                <p className="hb-about-person-description">Fourth-year Computer Science student, Dilla University</p>
                <a
                  className="hb-about-profile-link"
                  href="https://kuei-portfolio.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Portfolio
                </a>
              </div>
            </div>
            <div className="hb-about-person">
              <img src={paulPortrait} alt="Portrait of Paul Ruot Bayoch Gtaluak" loading="lazy" decoding="async" />
              <div className="hb-about-person-copy">
                <p className="hb-about-person-label">Gift presented to</p>
                <p className="hb-about-person-name">Paul Ruot Bayoch Gtaluak</p>
                <p className="hb-about-person-description">Community-service inspiration and intended beneficiary of the gift</p>
                <a
                  className="hb-about-profile-link"
                  href="https://www.facebook.com/share/1A5YVrCdby/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Facebook Profile
                </a>
              </div>
            </div>
          </div>
          <p className="hb-about-date">
            Initiative communicated: Monday, 16 November 2026 · 2:55 p.m.
          </p>
        </div>
      </section>

      <div className="hb-about-principles">
        {[
          ['Dignity & Consent', 'Stories and cases are published only when informed, documented consent is recorded and verified.'],
          ['Two-Layer Privacy', 'Confidential contact records and sensitive documents are strictly separated from public impact directories.'],
          ['Auditable Accountability', 'External bank transfers are recorded with supporting evidence and reviewed before organisational receipts are issued.'],
        ].map(([title, body]) => (
          <div key={title} className="hb-about-principle">
            <h2>{title}</h2>
            <p>{body}</p>
          </div>
        ))}
      </div>

      <div className="hb-about-actions">
        <Link to="/mission" className="hb-primary-action inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-3 text-sm font-bold transition-colors">
          Explore Mission & Vision
        </Link>
        <Link to="/how-it-works" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--hb-ui-border)] px-5 py-3 text-sm font-semibold text-[var(--hb-ui-text)] transition-colors hover:bg-[var(--hb-ui-surface-soft)]">
          How Verification Works
        </Link>
      </div>
    </div>
  );
}

export function MissionVisionPage() {
  const values = [
    'Human Dignity',
    'Compassion',
    'Integrity',
    'Transparency',
    'Accountability',
    'Community Empowerment',
    'Inclusion',
    'Trust',
    'Responsible Humanitarian Action',
  ];

  return (
    <main className="hb-institutional-page mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="hb-mission-hero relative overflow-hidden rounded-[1.75rem] border px-6 py-9 sm:px-10 sm:py-12 lg:px-14">
        <p className="hb-eyebrow">Purpose, direction and principles</p>
        <h1 className="hb-page-title mt-3 max-w-3xl text-4xl sm:text-5xl">Mission &amp; Vision</h1>
        <p className="hb-page-description mt-4 max-w-2xl text-base leading-7 sm:text-lg">
          A clear commitment to human dignity, community-led action and responsible support.
        </p>
        <div className="hb-mission-hero-mark" aria-hidden="true">HB</div>
      </header>

      <section className="mt-7 grid gap-5 lg:grid-cols-2" aria-label="Mission and vision statements">
        <article className="hb-statement-panel">
          <span className="hb-statement-kicker">01 / Our mission</span>
          <h2 className="hb-statement-title">Connect people with meaningful support.</h2>
          <p className="hb-statement-copy">
            To connect vulnerable communities with opportunities, resources, and compassionate assistance while preserving
            human dignity, privacy, transparency, and accountability.
          </p>
        </article>
        <article className="hb-statement-panel hb-statement-panel-alt">
          <span className="hb-statement-kicker">02 / Our vision</span>
          <h2 className="hb-statement-title">A future where every community can be heard.</h2>
          <p className="hb-statement-copy">
            To help build inclusive communities where genuine needs are recognised, people are treated with respect,
            and responsible support reaches those who need it through trusted, transparent connections.
          </p>
        </article>
      </section>

      <section className="mt-12 sm:mt-16" aria-labelledby="hb-guiding-values">
        <div className="max-w-2xl">
          <p className="hb-eyebrow">The principles behind our work</p>
          <h2 id="hb-guiding-values" className="hb-section-title mt-2">Guiding values</h2>
          <p className="hb-page-description mt-3">
            These principles shape how we listen, document needs, protect personal information and remain accountable.
          </p>
        </div>
        <ul className="hb-values-list mt-7">
          {values.map((value, index) => (
            <li key={value} className="hb-value-item">
              <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <strong>{value}</strong>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export function HowItWorksPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="max-w-2xl">
        <h1 className="font-editorial text-4xl font-semibold text-[#0B1F3A] dark:text-white">
          How HumanityBridge SS Works
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
          Humanitarian verification and transparent resource delivery follow four disciplined stages.
        </p>
      </div>

      <div className="space-y-4">
        {[
          ['01. Community Discovery & Documentation', 'Authorised Community Coordinators work alongside local committees to document community needs while keeping personal contact information in private records.'],
          ['02. Administrative & Safeguarding Verification', 'Platform Administrators inspect evidence, verify guardian or beneficiary consent, redact identifying details when required, and issue a public QR-verifiable reference.'],
          ['03. Direct & Accountable Support', 'Supporters may arrange contributions outside the platform through independently confirmed organisational channels. Staff record completed external bank transfers and submit supporting evidence for administrative review. HumanityBridge SS does not process online payments.'],
          ['04. Field Delivery & Impact Reporting', 'Coordinators log field visits and assistance delivered, creating a transparent record of support and community outcomes.'],
        ].map(([title, desc]) => (
          <div key={title} className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-editorial text-xl font-semibold text-[#0B1F3A] dark:text-white">{title}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GetInvolvedPage() {
  const pathways = [
    {
      number: '01',
      title: 'Volunteer with us',
      description: 'Offer your professional skills, local knowledge or time to support community-led programmes.',
      detail: 'Open to individuals',
      to: '/volunteer',
      action: 'Start volunteer application',
    },
    {
      number: '02',
      title: 'Build a partnership',
      description: 'Work with our team as an NGO, foundation, academic institution or responsible organisation.',
      detail: 'For organisations',
      to: '/partnerships',
      action: 'Send a partnership enquiry',
    },
    {
      number: '03',
      title: 'Community coordination',
      description: 'Share your interest in supporting local communities. Our coordination team will explain the vetting and authorisation process.',
      detail: 'Expression of interest',
      to: '/contact',
      action: 'Contact the coordination desk',
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <header className="relative overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white px-6 py-9 shadow-sm dark:border-slate-800 dark:bg-[#0D223D] sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" aria-hidden="true" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-700 dark:text-cyan-300">HumanityBridge SS · Community pathways</p>
        <h1 className="mt-3 max-w-3xl font-editorial text-4xl font-semibold tracking-tight text-[#0B1F3A] dark:text-white sm:text-5xl">
          Get involved. Make a meaningful difference.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg">
          Choose how you would like to contribute. You can send an application or enquiry directly through our public website — no account is required.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-2 dark:border-slate-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Public application pathways
          </span>
          <span className="rounded-full border border-slate-200 px-3 py-2 dark:border-slate-700">Reviewed by the coordination team</span>
        </div>
      </header>

      <section className="mt-8 grid gap-5 md:grid-cols-3" aria-label="Ways to get involved">
        {pathways.map((pathway) => (
          <article key={pathway.number} className="group flex min-h-[285px] flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-cyan-400/70 hover:shadow-lg dark:border-slate-800 dark:bg-[#0D223D]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold tracking-[0.16em] text-cyan-700 dark:text-cyan-300">{pathway.number} / PATHWAY</span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">{pathway.detail}</span>
            </div>
            <h2 className="mt-7 font-editorial text-2xl font-semibold text-[#0B1F3A] dark:text-white">{pathway.title}</h2>
            <p className="mt-3 flex-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{pathway.description}</p>
            <Link to={pathway.to} className="mt-7 inline-flex min-h-11 items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm font-semibold text-[#123F69] transition-colors hover:text-cyan-700 dark:border-slate-700 dark:text-cyan-300 dark:hover:text-white">
              <span>{pathway.action}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </article>
        ))}
      </section>

      <p className="mt-7 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
        Applications and enquiries are reviewed by the relevant team. Coordinator access is granted only after identity, references and role suitability have been checked and authorised.
      </p>
    </main>
  );
}

export function FAQPage() {
  const faqs = [
    ['How are humanitarian cases verified?', 'Every submitted case is reviewed by a Platform Administrator who inspects supporting evidence, checks consent records, and redacts any identifying contact details before public listing.'],
    ['Are beneficiary phone numbers or addresses ever published?', 'No. Private contact names, phone numbers, and exact household coordinates remain strictly inside access-controlled administrative vaults.'],
    ['Does HumanityBridge SS process online payments?', 'No. HumanityBridge SS does not accept online payments or collect card details. Contributions are arranged externally through independently confirmed organisational channels; completed bank transfers may then be recorded and reviewed by authorised staff.'],
    ['Can a Community Coordinator approve their own submission?', 'Never. Role permissions strictly separate field intake (COMMUNITY_COORDINATOR) from verification, publication, and financial governance (PLATFORM_ADMIN).'],
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <h1 className="font-editorial text-4xl font-semibold text-[#0B1F3A] dark:text-white">
        Frequently Asked Questions
      </h1>
      <div className="space-y-4">
        {faqs.map(([q, a]) => (
          <div key={q} className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#0B1F3A] dark:text-white">{q}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
