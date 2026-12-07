import { Calendar, Clock, MapPin, Plus, Send, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getOpportunityReadTime } from '../lib/readTime';
import type {
  Application,
  Opportunity,
  OpportunityKind,
  Profile,
} from '../types/artelia';

interface OpportunitiesViewProps {
  opportunities: Opportunity[];
  applications: Application[];
  profiles: Profile[];
  currentUser: Profile | null;
  onCreateOpportunity: (payload: {
    kind: OpportunityKind;
    title: string;
    organization: string;
    description: string;
    requiredSkills: string[];
    budgetLabel: string;
    locationLabel: string;
    isRemote: boolean;
    deadline: string;
  }) => Promise<void>;
  onApply: (
    opportunityId: string,
    portfolioUrl: string,
    proposal: string,
  ) => Promise<void>;
  onContactPoster: (posterId: string) => void;
  onOpenAuth: () => void;
}

export function OpportunitiesView({
  opportunities,
  applications,
  profiles,
  currentUser,
  onCreateOpportunity,
  onApply,
  onContactPoster,
  onOpenAuth,
}: OpportunitiesViewProps) {
  const [kindFilter, setKindFilter] = useState<'all' | OpportunityKind>('all');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<'listings' | 'applications'>('listings');

  const [selectedOpp, setSelectedOpp] = useState<Opportunity | null>(null);
  const [applyingOpp, setApplyingOpp] = useState<Opportunity | null>(null);
  const [portfolioUrl, setPortfolioUrl] = useState(currentUser?.websiteUrl || '');
  const [proposal, setProposal] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');

  useEffect(() => {
    setPortfolioUrl((prev) => prev || currentUser?.websiteUrl || '');
  }, [currentUser?.id, currentUser?.websiteUrl]);

  useEffect(() => {
    if (!selectedOpp && !applyingOpp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (applyingOpp) setApplyingOpp(null);
        else setSelectedOpp(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedOpp, applyingOpp]);

  const [showPostForm, setShowPostForm] = useState(false);
  const [kind, setKind] = useState<OpportunityKind>('commission');
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [description, setDescription] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [budgetLabel, setBudgetLabel] = useState('');
  const [locationLabel, setLocationLabel] = useState('Remote / Global');
  const [isRemote, setIsRemote] = useState(true);
  const [deadline, setDeadline] = useState('2027-02-28');
  const [creatingOpp, setCreatingOpp] = useState(false);
  const [createError, setCreateError] = useState('');

  const filtered = useMemo(() => {
    return opportunities.filter((opp) => {
      if (kindFilter !== 'all' && opp.kind !== kindFilter) return false;
      if (remoteOnly && !opp.isRemote) return false;
      return true;
    });
  }, [opportunities, kindFilter, remoteOnly]);

  const myApplications = currentUser
    ? applications.filter((a) => a.applicantId === currentUser.id)
    : [];

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingOpp) return;
    setApplyError('');
    setApplying(true);
    try {
      await onApply(applyingOpp.id, portfolioUrl, proposal);
      setApplyingOpp(null);
      setProposal('');
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Application failed.');
    } finally {
      setApplying(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    const parsedTime = Date.parse(deadline);
    if (Number.isNaN(parsedTime)) {
      setCreateError('Please enter a valid deadline date.');
      return;
    }
    setCreatingOpp(true);
    try {
      await onCreateOpportunity({
        kind,
        title,
        organization,
        description,
        requiredSkills: skillsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        budgetLabel,
        locationLabel,
        isRemote,
        deadline: new Date(parsedTime).toISOString(),
      });
      setTitle('');
      setOrganization('');
      setDescription('');
      setSkillsInput('');
      setBudgetLabel('');
      setShowPostForm(false);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Unable to post opportunity.',
      );
    } finally {
      setCreatingOpp(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 md:flex-row md:items-end dark:border-[#39312C]">
        <div>
          <h1 className="font-editorial text-4xl sm:text-5xl">
            Opportunities
          </h1>
          <p className="mt-2 text-sm text-[#756A64] dark:text-[#B9ACA3]">
            Open calls, studio roles, commissions, and collaborations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-[#E8DDD3] bg-white p-1 dark:border-[#39312C] dark:bg-[#24201D]">
            <button
              type="button"
              onClick={() => setActiveTab('listings')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                activeTab === 'listings'
                  ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                  : 'text-[#756A64] dark:text-[#B9ACA3]'
              }`}
            >
              Openings ({opportunities.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
                activeTab === 'applications'
                  ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                  : 'text-[#756A64] dark:text-[#B9ACA3]'
              }`}
            >
              My applications ({myApplications.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!currentUser) onOpenAuth();
              else {
                setCreateError('');
                setShowPostForm((v) => !v);
              }
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F04432] px-4 text-xs font-medium text-white dark:bg-[#FF624C] dark:text-[#171412]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Post listing</span>
          </button>
        </div>
      </div>

      {showPostForm && currentUser && (
        <form
          onSubmit={handleCreateSubmit}
          className="mt-8 grid grid-cols-1 gap-4 rounded-2xl border border-[#E8DDD3] bg-white p-6 md:grid-cols-2 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <h2 className="font-editorial text-2xl md:col-span-2">
            Post an opportunity
          </h2>
          <div>
            <label className="block text-xs font-semibold">Category</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as OpportunityKind)}
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            >
              <option value="commission">Commission</option>
              <option value="job">Studio / Full-time role</option>
              <option value="collaboration">Collaboration</option>
              <option value="competition">Open call / Fellowship</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold">Organization *</label>
            <input
              required
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold">Title *</label>
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold">Brief & scope *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Budget / compensation</label>
            <input
              required
              type="text"
              value={budgetLabel}
              onChange={(e) => setBudgetLabel(e.target.value)}
              placeholder="e.g. €15,000 grant"
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Skills (comma separated)</label>
            <input
              type="text"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="Sculpture, Three.js, Sound"
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Location</label>
            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Deadline</label>
            <input
              required
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={isRemote}
              onChange={(e) => setIsRemote(e.target.checked)}
              className="accent-[#F04432]"
            />
            <span>Remote-friendly</span>
          </label>
          <div className="flex items-center justify-end gap-2">
            {createError && (
              <span className="mr-auto text-xs text-[#F04432] dark:text-[#FF624C]">
                {createError}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowPostForm(false)}
              className="rounded-lg border border-[#E8DDD3] px-4 py-2 text-xs dark:border-[#39312C]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingOpp}
              className="rounded-lg bg-[#F04432] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {creatingOpp ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'listings' ? (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'All'],
                  ['job', 'Jobs'],
                  ['commission', 'Commissions'],
                  ['collaboration', 'Collaborations'],
                  ['competition', 'Open calls'],
                ] as Array<['all' | OpportunityKind, string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium ${
                    kindFilter === k
                      ? 'border-[#211816] bg-[#211816] text-[#F7EFE6] dark:border-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                      : 'border-[#E8DDD3] bg-white text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setRemoteOnly((v) => !v)}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium ${
                remoteOnly
                  ? 'border-[#211816] bg-[#D7F36A] text-[#211816]'
                  : 'border-[#E8DDD3] bg-white text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]'
              }`}
            >
              Remote only
            </button>
          </div>

          {filtered.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-[#E8DDD3] bg-white p-12 text-center dark:border-[#39312C] dark:bg-[#24201D]">
              <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
                No matching openings
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#756A64] dark:text-[#B9ACA3]">
                Try another category or turn off the remote filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setKindFilter('all');
                  setRemoteOnly(false);
                }}
                className="mt-5 rounded-lg border border-[#211816] px-4 py-2 text-xs font-medium dark:border-[#F7EFE6]"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="mt-8 space-y-5">
              {filtered.map((opp) => {
                const poster = profiles.find((p) => p.id === opp.posterId);
                const alreadyApplied = myApplications.some(
                  (a) => a.opportunityId === opp.id,
                );

                return (
                  <article
                    key={opp.id}
                    className="rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
                  >
                    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                      <div>
                        <div className="text-xs font-medium capitalize text-[#F04432] dark:text-[#FF624C]">
                          {opp.kind} · {opp.organization}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedOpp(opp)}
                          className="mt-1.5 text-left font-editorial text-3xl text-[#211816] transition-colors hover:text-[#F04432] dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                        >
                          {opp.title}
                        </button>
                        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {opp.locationLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            Due {new Date(opp.deadline).toLocaleDateString()}
                          </span>
                          <span className="tabular-nums">
                            {opp.applicantCount} applied
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-left md:text-right">
                        <div className="text-lg font-semibold tabular-nums">
                          {opp.budgetLabel}
                        </div>
                        <div className="mt-1 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                          Posted by {poster?.displayName || 'Curator'}
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                      {opp.description}
                    </p>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#E8DDD3] pt-4 dark:border-[#39312C]">
                      <div className="text-xs text-[#211816] dark:text-[#F7EFE6]">
                        Skills: {opp.requiredSkills.join(' · ') || 'Open'}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedOpp(opp)}
                          className="rounded-lg border border-[#E8DDD3] px-3.5 py-2 text-xs font-medium text-[#211816] transition-colors hover:border-[#211816] dark:border-[#39312C] dark:text-[#F7EFE6] dark:hover:border-[#F7EFE6]"
                        >
                          Read brief
                        </button>

                        {poster && poster.id !== currentUser?.id && (
                          <button
                            type="button"
                            onClick={() => onContactPoster(poster.id)}
                            className="rounded-lg border border-[#E8DDD3] px-3.5 py-2 text-xs font-medium hover:border-[#211816] dark:border-[#39312C]"
                          >
                            Message
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={alreadyApplied}
                          onClick={() => {
                            if (!currentUser) onOpenAuth();
                            else {
                              setApplyError('');
                              setApplyingOpp(opp);
                            }
                          }}
                          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                            alreadyApplied
                              ? 'bg-[#D7F36A] text-[#211816]'
                              : 'bg-[#211816] text-[#F7EFE6] hover:bg-[#3a2d29] dark:bg-[#F7EFE6] dark:text-[#171412]'
                          }`}
                        >
                          {alreadyApplied ? 'Applied' : 'Apply'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="mt-8 space-y-4">
          {myApplications.length === 0 ? (
            <div className="rounded-2xl border border-[#E8DDD3] bg-white p-10 text-center text-sm text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]">
              You have not applied to any listings yet.
            </div>
          ) : (
            myApplications.map((app) => {
              const opp = opportunities.find((o) => o.id === app.opportunityId);
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => opp && setSelectedOpp(opp)}
                  className="flex w-full flex-col justify-between gap-4 rounded-xl border border-[#E8DDD3] bg-white p-5 text-left transition-colors hover:border-[#211816]/30 sm:flex-row sm:items-center dark:border-[#39312C] dark:bg-[#24201D] dark:hover:border-[#F7EFE6]/30"
                >
                  <div>
                    <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      {opp?.organization} · Sent{' '}
                      {new Date(app.createdAt).toLocaleDateString()}
                    </div>
                    <div className="mt-1 text-lg font-medium">{opp?.title}</div>
                    <p className="mt-1 line-clamp-2 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      {app.proposal}
                    </p>
                  </div>
                  <span className="self-start rounded-lg bg-[#D7F36A] px-3 py-1.5 text-xs font-semibold capitalize text-[#211816] sm:self-center">
                    {app.status.replace('_', ' ')}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Opportunity Detail Modal */}
      {selectedOpp && (() => {
        const poster = profiles.find((p) => p.id === selectedOpp.posterId);
        const alreadyApplied = myApplications.some(
          (a) => a.opportunityId === selectedOpp.id,
        );
        const readTime = getOpportunityReadTime(selectedOpp);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
            onClick={() => setSelectedOpp(null)}
            role="dialog"
            aria-modal="true"
            aria-label={selectedOpp.title}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E8DDD3] bg-[#F7EFE6] p-6 text-[#211816] shadow-2xl sm:p-8 dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
            >
              <button
                type="button"
                onClick={() => setSelectedOpp(null)}
                aria-label="Close opportunity detail"
                className="absolute right-5 top-5 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8DDD3] bg-white text-[#211816] transition-colors hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="pr-12">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-medium capitalize text-[#F04432] dark:text-[#FF624C]">
                    {selectedOpp.kind} · {selectedOpp.organization}
                  </span>
                  <span
                    title={`${readTime.wordCount} words`}
                    aria-label={`Estimated reading time: ${readTime.label}`}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#E8DDD3] bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]"
                  >
                    <Clock className="h-3 w-3 text-[#F04432] dark:text-[#FF624C]" />
                    {readTime.label}
                  </span>
                </div>

                <h2 className="mt-2 font-editorial text-3xl leading-tight sm:text-4xl">
                  {selectedOpp.title}
                </h2>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-[#E8DDD3] bg-white p-4 text-xs sm:grid-cols-3 dark:border-[#39312C] dark:bg-[#24201D]">
                <div>
                  <div className="text-[#756A64] dark:text-[#B9ACA3]">Budget</div>
                  <div className="mt-1 font-semibold tabular-nums text-[#211816] dark:text-[#F7EFE6]">
                    {selectedOpp.budgetLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[#756A64] dark:text-[#B9ACA3]">Location</div>
                  <div className="mt-1 inline-flex items-center gap-1 font-medium text-[#211816] dark:text-[#F7EFE6]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F04432] dark:text-[#FF624C]" />
                    <span>{selectedOpp.locationLabel}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[#756A64] dark:text-[#B9ACA3]">Deadline</div>
                  <div className="mt-1 inline-flex items-center gap-1 font-medium tabular-nums text-[#211816] dark:text-[#F7EFE6]">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[#F04432] dark:text-[#FF624C]" />
                    <span>{new Date(selectedOpp.deadline).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Brief
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#211816] dark:text-[#F7EFE6]">
                  {selectedOpp.description}
                </p>
              </div>

              <dl className="mt-6 divide-y divide-[#E8DDD3] border-y border-[#E8DDD3] text-xs dark:divide-[#39312C] dark:border-[#39312C]">
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="text-[#756A64] dark:text-[#B9ACA3]">Skills</dt>
                  <dd className="text-right font-medium">
                    {selectedOpp.requiredSkills.join(' · ') || 'Open'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[#756A64] dark:text-[#B9ACA3]">Location type</dt>
                  <dd className="font-medium">
                    {selectedOpp.isRemote ? 'Remote-friendly' : 'On-site'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[#756A64] dark:text-[#B9ACA3]">Applications</dt>
                  <dd className="font-medium tabular-nums">
                    {selectedOpp.applicantCount} received
                  </dd>
                </div>
                {poster && (
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt className="text-[#756A64] dark:text-[#B9ACA3]">Posted by</dt>
                    <dd className="font-medium">
                      {poster.displayName} (@{poster.username})
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
                {poster && poster.id !== currentUser?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOpp(null);
                      onContactPoster(poster.id);
                    }}
                    className="rounded-lg border border-[#E8DDD3] bg-white px-4 py-2 text-xs font-medium hover:border-[#211816] dark:border-[#39312C] dark:bg-[#24201D]"
                  >
                    Message
                  </button>
                )}

                <button
                  type="button"
                  disabled={alreadyApplied}
                  onClick={() => {
                    const target = selectedOpp;
                    setSelectedOpp(null);
                    if (!currentUser) onOpenAuth();
                    else {
                      setApplyError('');
                      setApplyingOpp(target);
                    }
                  }}
                  className={`rounded-lg px-5 py-2 text-xs font-semibold ${
                    alreadyApplied
                      ? 'bg-[#D7F36A] text-[#211816]'
                      : 'bg-[#F04432] text-white hover:opacity-95 dark:bg-[#FF624C] dark:text-[#171412]'
                  }`}
                >
                  {alreadyApplied ? 'Applied' : 'Apply'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Application Modal */}
      {applyingOpp && (() => {
        const readTime = getOpportunityReadTime(applyingOpp);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            onClick={() => setApplyingOpp(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`Apply to ${applyingOpp.title}`}
          >
            <form
              onSubmit={handleApplySubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-[#E8DDD3] bg-[#F7EFE6] p-6 text-[#211816] shadow-2xl dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  {applyingOpp.organization}
                </p>
                <span
                  title={`${readTime.wordCount} words`}
                  aria-label={`Estimated reading time: ${readTime.label}`}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#E8DDD3] bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]"
                >
                  <Clock className="h-3 w-3 text-[#F04432] dark:text-[#FF624C]" />
                  {readTime.label}
                </span>
              </div>
              <h3 className="mt-1 font-editorial text-2xl">{applyingOpp.title}</h3>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold">Portfolio link</label>
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    Short proposal *
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={4}
                    value={proposal}
                    onChange={(e) => setProposal(e.target.value)}
                    placeholder="Share your approach, relevant work, and availability..."
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#24201D]"
                  />
                </div>
                {applyError && (
                  <p className="text-xs text-[#F04432] dark:text-[#FF624C]">
                    {applyError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setApplyingOpp(null)}
                    className="rounded-lg border border-[#E8DDD3] px-4 py-2 text-xs dark:border-[#39312C]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={applying}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F04432] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{applying ? 'Sending...' : 'Send application'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}
