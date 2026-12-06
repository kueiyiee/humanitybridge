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
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="max-w-2xl">
        <h1 className="font-editorial text-4xl font-semibold text-[#0B1F3A] dark:text-white">
          Get Involved
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
          Join HumanityBridge SS as a contributor, community coordinator applicant, or organisational partner.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-editorial text-xl font-semibold">Organisational Partnerships</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Collaborate with HumanityBridge SS as an NGO, foundation, medical mission, or academic institution.
            </p>
          </div>
          <Link to="/partnerships" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#123F69] dark:text-[#00BCEB]">
            <span>Submit Partnership Enquiry</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="bg-white dark:bg-[#0D223D] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-editorial text-xl font-semibold">Community Coordinator Portal</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Regional leaders can apply for an authorised coordinator account subject to administrative vetting.
            </p>
          </div>
          <Link to="/login?tab=register" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#123F69] dark:text-[#00BCEB]">
            <span>Apply for Coordinator Access</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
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
