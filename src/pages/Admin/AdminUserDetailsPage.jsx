import RecentWork from '../../components/packing/RecentWork';
import LocationFields from "../../components/common/LocationFields";
import { needsMapReview, profileLocationPatch } from "../../utils/customerLocation";
import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { FiChevronLeft, FiCopy } from "react-icons/fi";
import { toast } from "react-toastify";

import Loader from "../../components/common/Loader";
import ErrorMessage from "../../components/common/ErrorMessage";
import ApproveUserModal from "../../components/admin/ApproveUserModal";
import { copyTextToClipboard } from "../../utils/clipboard";

import {
  useGetUserByIdQuery,
  useUpdateUserMutation,
  useUpdateUserApprovalStatusMutation,
  useUpdateUserPasswordByAdminMutation,
} from "../../features/users/usersApiSlice";
import { useGetPriceRulesQuery } from "../../features/priceRules/priceRulesApiSlice";
import {
  useGetUserPricesQuery,
  useUpsertUserPriceMutation,
  useDeleteUserPriceMutation,
} from "../../features/userPrices/userPricesApiSlice";
import {
  formatSignupDuration,
  formatUtmSummary,
  getRegistrationEvidenceMeta,
  hasUtmValues,
} from "../../utils/registrationAuditDisplay";

function hasRegistrationAudit(audit) {
  return getRegistrationEvidenceMeta(audit).hasAudit;
}

function formatAuditValue(value) {
  if (value === 0) return "0";
  const text = String(value ?? "").trim();
  return text || "Not captured";
}

function formatAuditDate(value) {
  if (!value) return "Not captured";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not captured";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatAuditDimensions(width, height) {
  const safeWidth = Number(width);
  const safeHeight = Number(height);
  if (
    !Number.isFinite(safeWidth) ||
    !Number.isFinite(safeHeight) ||
    safeWidth <= 0 ||
    safeHeight <= 0
  ) {
    return "Not captured";
  }
  return `${Math.round(safeWidth)} x ${Math.round(safeHeight)}`;
}

function AuditField({ label, value, mono = false, copyValue, copyLabel }) {
  const displayValue = formatAuditValue(value);
  const copiedValue = String(copyValue ?? "").trim();
  const canCopy = Boolean(copiedValue);

  const onCopy = async () => {
    if (!canCopy) return;
    try {
      await copyTextToClipboard(copiedValue);
      toast.success(`${copyLabel || label} copied.`);
    } catch {
      toast.error(`Could not copy ${String(copyLabel || label).toLowerCase()}.`);
    }
  };

  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className="mt-1 flex min-w-0 items-start gap-2">
        <div
          className={[
            "min-w-0 flex-1 break-words text-sm font-semibold text-slate-800",
            mono ? "font-mono text-xs" : "",
          ].join(" ")}
          title={typeof value === "string" ? value : undefined}
        >
          {displayValue}
        </div>
        {canCopy ? (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 ring-1 ring-slate-200 hover:bg-white hover:text-slate-700"
            title={`Copy ${String(copyLabel || label).toLowerCase()}`}
            aria-label={`Copy ${String(copyLabel || label).toLowerCase()}`}
          >
            <FiCopy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function AuditSection({ title, children }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        {children}
      </div>
    </div>
  );
}

function SignupContextPanel({ audit }) {
  if (!hasRegistrationAudit(audit)) {
    return (
      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-900">
          Signup Context
        </div>
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-500 ring-1 ring-slate-100">
          Not captured
        </div>
      </div>
    );
  }

  const evidence = getRegistrationEvidenceMeta(audit);
  const utm = audit?.utm || {};
  const hasUtm = hasUtmValues(utm);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <AuditSection title="Registration Evidence">
        <AuditField
          label="IP address"
          value={evidence.ipLabel}
          mono
          copyValue={audit?.ip}
          copyLabel="IP address"
        />
        <AuditField label="IP source" value={audit?.ipSource} mono />
        <AuditField label="IP country" value={audit?.ipCountry} mono />
        <AuditField label="Email domain" value={audit?.emailDomain} mono />
        <AuditField
          label="Previous same-IP signups"
          value={evidence.sameIpCount}
        />
        <AuditField
          label="Previous same email-domain signups"
          value={evidence.sameEmailDomainCount}
        />
        <AuditField
          label="Previous same-browser signups"
          value={evidence.sameBrowserContextCount}
        />
        <AuditField
          label="Signup duration"
          value={formatSignupDuration(audit?.signupDurationMs)}
        />
      </AuditSection>

      <AuditSection title="Source">
        <AuditField label="Referrer" value={audit?.referrer} mono />
        <AuditField label="Landing path" value={audit?.landingPath} mono />
        {hasUtm ? (
          <>
            <AuditField label="UTM summary" value={formatUtmSummary(utm)} mono />
            {utm.source ? <AuditField label="UTM source" value={utm.source} mono /> : null}
            {utm.medium ? <AuditField label="UTM medium" value={utm.medium} mono /> : null}
            {utm.campaign ? (
              <AuditField label="UTM campaign" value={utm.campaign} mono />
            ) : null}
            {utm.term ? <AuditField label="UTM term" value={utm.term} mono /> : null}
            {utm.content ? (
              <AuditField label="UTM content" value={utm.content} mono />
            ) : null}
          </>
        ) : null}
      </AuditSection>

      <AuditSection title="Browser Context">
        <AuditField label="Timezone" value={audit?.timezone} mono />
        <AuditField label="Browser language" value={audit?.browserLanguage} mono />
        <AuditField label="Browser" value={audit?.browserName} />
        <AuditField label="Operating system" value={audit?.osName} />
        <AuditField label="Device type" value={audit?.deviceType} />
        <AuditField
          label="Screen size"
          value={formatAuditDimensions(audit?.screenWidth, audit?.screenHeight)}
          mono
        />
        <AuditField
          label="Viewport size"
          value={formatAuditDimensions(audit?.viewportWidth, audit?.viewportHeight)}
          mono
        />
      </AuditSection>

      <AuditSection title="Raw Technical">
        <AuditField label="Captured at" value={formatAuditDate(audit?.capturedAt)} />
        <AuditField label="Origin" value={audit?.origin} mono />
        <AuditField label="Accept language" value={audit?.acceptLanguage} mono />
        <AuditField label="User agent" value={audit?.userAgent} mono />
      </AuditSection>
    </div>
  );
}

const parsePrice = (value) => {
  if (value === "" || value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
};

const MAX_ADMIN_NOTE_LENGTH = 2000;
const USER_LIST_QUERY_KEYS = ["page", "search", "role", "approvalStatus", "sort"];

function buildUsersListHref(rawSearch = "") {
  const source = new URLSearchParams(rawSearch);
  const filtered = new URLSearchParams();

  for (const key of USER_LIST_QUERY_KEYS) {
    const value = source.get(key);
    if (value) filtered.set(key, value);
  }

  const qs = filtered.toString();
  return qs ? `/admin/users?${qs}` : "/admin/users";
}

export default function AdminUserDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backToUsersHref = useMemo(
    () => buildUsersListHref(location.search),
    [location.search]
  );

  const {
    data: userResult,
    isLoading,
    isError,
    error,
    isFetching,
    refetch: refetchUser,
  } = useGetUserByIdQuery(id, { skip: !id });

  const user = userResult?.data ?? userResult;
  const userId = user?._id || user?.id;

  const [updateUser, { isLoading: isSaving, error: saveError }] =
    useUpdateUserMutation();
  const [
    updateUserAdminNote,
    { isLoading: isSavingAdminNote, error: adminNoteError },
  ] = useUpdateUserMutation();
  const [
    updateUserApprovalStatus,
    { isLoading: isUpdatingApproval, error: approvalError },
  ] = useUpdateUserApprovalStatusMutation();
  const [
    updateUserPasswordByAdmin,
    { isLoading: isUpdatingPassword, error: passwordError },
  ] = useUpdateUserPasswordByAdminMutation();
  const [upsertUserPrice, { isLoading: isUpserting, error: upsertError }] =
    useUpsertUserPriceMutation();
  const [deleteUserPrice, { isLoading: isDeleting, error: deleteError }] =
    useDeleteUserPriceMutation();

  const [activeTab, setActiveTab] = useState("info");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [deliveryContactName, setDeliveryContactName] = useState("");
  const [deliveryPhoneNumber, setDeliveryPhoneNumber] = useState("");
  const [secondaryPhoneNumber, setSecondaryPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryGoogleMapsUrl, setDeliveryGoogleMapsUrl] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [canDeliverAsOwner, setCanDeliverAsOwner] = useState(false);
  const [isWorker, setIsWorker] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState("Approved");
  const [adminNote, setAdminNote] = useState("");
  const [adminNoteBase, setAdminNoteBase] = useState("");
  const [saved, setSaved] = useState(false);
  const [approvalSaved, setApprovalSaved] = useState(false);
  const [adminNoteSaved, setAdminNoteSaved] = useState(false);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [approvalModalNote, setApprovalModalNote] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loadedUserKey, setLoadedUserKey] = useState("");

  const [newRule, setNewRule] = useState("");
  const [newPriceStr, setNewPriceStr] = useState("");
  const [editRowId, setEditRowId] = useState(null);
  const [editPriceStr, setEditPriceStr] = useState("");

  const [infoBase, setInfoBase] = useState(null);
  const [confirmedMapLocation, setConfirmedMapLocation] = useState(false);
  const userKey = user ? userId : "";

  function loadInfoFields(next) {
    setInfoBase(next);
    setConfirmedMapLocation(false);
    setName(next.name || "");
    setEmail(next.email || "");
    setPhoneNumber(next.phoneNumber || "");
    setSecondaryPhoneNumber(next.secondaryPhoneNumber || "");
    setDeliveryContactName(next.deliveryContactName || "");
    setDeliveryPhoneNumber(next.deliveryPhoneNumber || "");
    setAddress(next.address || "");
    setDeliveryGoogleMapsUrl(next.deliveryGoogleMapsUrl || "");
    setDeliveryNotes(next.deliveryNotes || "");
    setIsAdmin(Boolean(next.isAdmin));
    setCanDeliverAsOwner(Boolean(next.canDeliverAsOwner));
    setIsWorker(Boolean(next.isWorker));
  }

  if (user && loadedUserKey !== userKey) {
    loadInfoFields(user);
    setApprovalStatus(user.approvalStatus || "Approved");
    setAdminNote(user.adminNote || "");
    setAdminNoteBase(String(user.adminNote || "").trim());
    setSaved(false);
    setApprovalSaved(false);
    setAdminNoteSaved(false);
    setApprovalModalOpen(false);
    setApprovalModalNote("");
    setPassword("");
    setConfirmPassword("");
    setActiveTab("info");
    setNewRule("");
    setNewPriceStr("");
    setEditRowId(null);
    setEditPriceStr("");
    setLoadedUserKey(userKey);
  }

  const shouldLoadPricing = Boolean(userId) && activeTab === "pricing";

  const {
    data: userPricesResult,
    isLoading: isUserPricesLoading,
    error: userPricesError,
  } = useGetUserPricesQuery(userId, { skip: !shouldLoadPricing });

  const {
    data: priceRulesResult,
    isLoading: isRulesLoading,
    error: rulesError,
  } = useGetPriceRulesQuery(undefined, { skip: !shouldLoadPricing });

  const userPrices = useMemo(
    () => userPricesResult?.data || [],
    [userPricesResult?.data]
  );
  const priceRules = useMemo(
    () => priceRulesResult?.data || [],
    [priceRulesResult?.data]
  );

  const availableRules = useMemo(() => {
    const used = new Set(userPrices.map((p) => p.priceRule));
    return priceRules.filter((rule) => rule?.code && !used.has(rule.code));
  }, [userPrices, priceRules]);
  const activeNewRule =
    newRule && availableRules.some((rule) => rule.code === newRule)
      ? newRule
      : "";
  const activeEditRowId =
    editRowId && userPrices.some((p) => p._id === editRowId) ? editRowId : null;

  const hasInfoChanges = useMemo(() => {
    if (!infoBase) return false;
    const base = {
      name: String(infoBase.name || "").trim(),
      email: String(infoBase.email || "").trim().toLowerCase(),
      phoneNumber: String(infoBase.phoneNumber || "").trim(),
      secondaryPhoneNumber: String(infoBase.secondaryPhoneNumber || "").trim(),
      deliveryContactName: String(infoBase.deliveryContactName || "").trim(),
      deliveryPhoneNumber: String(infoBase.deliveryPhoneNumber || "").trim(),
      address: String(infoBase.address || "").trim(),
      deliveryGoogleMapsUrl: String(infoBase.deliveryGoogleMapsUrl || "").trim(),
      deliveryNotes: String(infoBase.deliveryNotes || "").trim(),
      isAdmin: Boolean(infoBase.isAdmin),
      canDeliverAsOwner: Boolean(infoBase.canDeliverAsOwner),
      isWorker: Boolean(infoBase.isWorker),
    };
    const current = {
      name: String(name || "").trim(),
      email: String(email || "").trim().toLowerCase(),
      phoneNumber: String(phoneNumber || "").trim(),
      secondaryPhoneNumber: String(secondaryPhoneNumber || "").trim(),
      deliveryContactName: deliveryContactName.trim(),
      deliveryPhoneNumber: deliveryPhoneNumber.trim(),
      address: String(address || "").trim(),
      deliveryGoogleMapsUrl: String(deliveryGoogleMapsUrl || "").trim(),
      deliveryNotes: String(deliveryNotes || "").trim(),
      isAdmin: Boolean(isAdmin),
      canDeliverAsOwner: isAdmin && canDeliverAsOwner,
      isWorker: Boolean(isWorker),
    };
    return Object.keys(base).some((key) => base[key] !== current[key]);
  }, [
    infoBase,
    name,
    email,
    phoneNumber,
    secondaryPhoneNumber,
    deliveryContactName,
    deliveryPhoneNumber,
    address,
    deliveryGoogleMapsUrl,
    deliveryNotes,
    isAdmin,
    canDeliverAsOwner,
    isWorker,
  ]);

  const mapReviewPending = needsMapReview([infoBase], { address, googleMapsUrl: deliveryGoogleMapsUrl }) && !confirmedMapLocation;
  const canUpdateInfo = hasInfoChanges && !isSaving && !mapReviewPending;
  const approvalBase = String(user?.approvalStatus || "Approved");
  const effectiveApprovalStatus = isAdmin ? "Approved" : approvalStatus;
  const hasApprovalChanges = effectiveApprovalStatus !== approvalBase;
  const canUpdateApproval =
    Boolean(userId) && hasApprovalChanges && !isUpdatingApproval && !isAdmin;
  const hasAdminNoteChanges = String(adminNote || "").trim() !== adminNoteBase;
  const canSaveAdminNote =
    Boolean(userId) && hasAdminNoteChanges && !isSavingAdminNote;

  const isPricingBusy =
    isUserPricesLoading || isRulesLoading || isUpserting || isDeleting;

  const pricingError =
    userPricesError || rulesError || upsertError || deleteError;
  const newPrice = parsePrice(newPriceStr);
  const canUpdatePassword =
    password.length >= 6 &&
    confirmPassword.length >= 6 &&
    password === confirmPassword &&
    !isUpdatingPassword;

  const onSaveUserInfo = async () => {
    if (!userId || !hasInfoChanges || mapReviewPending) return;
    setSaved(false);

    const payload = {
      id: userId,
      name: name.trim(),
      email: email.trim(),
      phoneNumber: phoneNumber.trim(),
      secondaryPhoneNumber: secondaryPhoneNumber.trim(),
      deliveryContactName: deliveryContactName.trim(),
      deliveryPhoneNumber: deliveryPhoneNumber.trim(),
      ...profileLocationPatch(infoBase, { address, googleMapsUrl: deliveryGoogleMapsUrl }, confirmedMapLocation),
      deliveryNotes: deliveryNotes.trim(),
      isAdmin,
      canDeliverAsOwner: Boolean(isAdmin && canDeliverAsOwner),
      isWorker,
    };

    try {
      for (const key of ['name', 'email', 'phoneNumber', 'secondaryPhoneNumber', 'deliveryContactName', 'deliveryPhoneNumber', 'deliveryNotes', 'isAdmin', 'isWorker', 'canDeliverAsOwner']) {
        const old = typeof payload[key] === 'boolean' ? Boolean(infoBase?.[key]) : String(infoBase?.[key] || '').trim();
        if (payload[key] === old) delete payload[key];
      }
      const response = await updateUser(payload).unwrap();
      loadInfoFields({ ...infoBase, ...response.data });
      setSaved(true);
      toast.success("User info updated.");
    } catch {
      // ErrorMessage handles it
    }
  };

  const submitApprovalStatus = async (nextStatus, nextAdminNote) => {
    if (!userId) return;
    setApprovalSaved(false);

    const payload = {
      id: userId,
      approvalStatus: nextStatus,
    };

    if (nextAdminNote !== undefined) {
      payload.adminNote = nextAdminNote;
    }

    const res = await updateUserApprovalStatus(payload).unwrap();
    if (nextAdminNote !== undefined) {
      const savedNote = res?.data?.adminNote ?? nextAdminNote;
      setAdminNote(savedNote);
      setAdminNoteBase(String(savedNote || "").trim());
      setAdminNoteSaved(false);
    }
    setApprovalSaved(true);
    toast.success(nextStatus === "Approved" ? "User approved." : "Approval status updated.");
  };

  const onUpdateApproval = async () => {
    if (!userId || !canUpdateApproval) return;

    if (effectiveApprovalStatus === "Approved" && approvalBase !== "Approved") {
      setApprovalModalNote(adminNote);
      setApprovalModalOpen(true);
      return;
    }

    try {
      await submitApprovalStatus(effectiveApprovalStatus);
    } catch {
      // ErrorMessage handles it
    }
  };

  const onConfirmApproval = async () => {
    try {
      await submitApprovalStatus("Approved", approvalModalNote);
      setApprovalModalOpen(false);
      setApprovalModalNote("");
    } catch {
      // ErrorMessage inside the modal handles it
    }
  };

  const closeApprovalModal = () => {
    if (isUpdatingApproval) return;
    setApprovalModalOpen(false);
    setApprovalModalNote("");
  };

  const onSaveAdminNote = async () => {
    if (!userId || !canSaveAdminNote) return;
    setAdminNoteSaved(false);

    try {
      const res = await updateUserAdminNote({
        id: userId,
        adminNote,
      }).unwrap();
      const savedNote = res?.data?.adminNote ?? adminNote;
      setAdminNote(savedNote);
      setAdminNoteBase(String(savedNote || "").trim());
      setAdminNoteSaved(true);
      toast.success("Internal note updated.");
    } catch {
      // ErrorMessage handles it
    }
  };

  const onUpdatePassword = async () => {
    if (!userId || !canUpdatePassword) return;
    try {
      await updateUserPasswordByAdmin({ id: userId, password }).unwrap();
      setPassword("");
      setConfirmPassword("");
      toast.success("Password updated.");
    } catch {
      // ErrorMessage handles it
    }
  };

  const onAddPrice = async () => {
    const price = parsePrice(newPriceStr);
    if (!userId || !activeNewRule || price == null) return;

    try {
      await upsertUserPrice({
        userId,
        priceRule: activeNewRule,
        unitPrice: price,
      }).unwrap();
      setNewRule("");
      setNewPriceStr("");
      toast.success(`UserPrice record added.`);
    } catch {
      // ErrorMessage handles it
    }
  };

  const onStartEdit = (row) => {
    if (!row?._id) return;
    setEditRowId(row._id);
    setEditPriceStr(String(row.unitPrice ?? ""));
  };

  const onCancelEdit = () => {
    setEditRowId(null);
    setEditPriceStr("");
  };

  const onSaveEdit = async (row) => {
    const price = parsePrice(editPriceStr);
    if (!row?._id || !userId || price == null) return;

    try {
      await upsertUserPrice({
        userId,
        priceRule: row.priceRule,
        unitPrice: price,
      }).unwrap();
      setEditRowId(null);
      setEditPriceStr("");
      toast.success(`UserPrice record updated.`);
    } catch {
      // ErrorMessage handles it
    }
  };

  const onDeletePrice = async (row) => {
    if (!row?._id || !userId) return;
    const ok = confirm(`Delete?`);
    if (!ok) return;

    try {
      await deleteUserPrice({ id: row._id, userId }).unwrap();
      toast.success(`UserPrice record Deleted`);
    } catch {
      // ErrorMessage handles it
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <Loader />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <ErrorMessage error={error} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-900">
          User not found
        </div>
        <div className="mt-1 text-sm text-slate-500">
          The user data is missing from the response.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
        <button
          type="button"
          onClick={() => navigate(backToUsersHref)}
          className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <FiChevronLeft className="h-4 w-4" />
          Back to users
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="text-lg font-semibold text-slate-900">User Details</div>
          <span className="text-xs text-slate-400">/</span>
          <div className="text-sm font-semibold text-slate-700">
            {user.name || user.email || user._id}
          </div>
          {isFetching ? (
            <span className="text-xs text-slate-400">Refreshing...</span>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "info", label: "User Info" },
            { id: "approval", label: "Approval" },
            { id: "signup", label: "Signup Context" },
            { id: "pricing", label: "User Pricing" },
            { id: "work", label: "Work report" },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={isActive}
                className={[
                  "inline-flex items-center rounded-xl border px-3 py-2 text-xs font-semibold transition",
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                ].join(" ")}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "work" ? <RecentWork key={userId} workerId={userId} /> : activeTab === "info" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-900">
              Basic Information
            </div>
            <div className="mt-1 text-sm text-slate-500">
              Update contact information and role.
            </div>

            <fieldset className="mt-4 rounded-xl border border-slate-200 px-4 pb-4">
              <legend className="px-1 text-xs font-semibold text-slate-500">Account access</legend>
              {isAdmin && <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={canDeliverAsOwner} onChange={event => setCanDeliverAsOwner(event.target.checked)} />
                Available for owner deliveries
              </label>}
              <label className="mt-4 flex min-h-11 items-center gap-3 text-sm text-slate-700">
                <input type="checkbox" checked={isWorker} onChange={(event) => setIsWorker(event.target.checked)} className="h-4 w-4" />
                <span><span className="font-semibold">Worker access</span><span className="ml-2 text-xs text-slate-500">Can pack or deliver assigned orders. Changing access signs this account out.</span></span>
              </label>
              <div className="mt-4 flex items-center gap-3">
                <input
                  id="user-admin-toggle"
                  type="checkbox"
                  checked={isAdmin}
                  onChange={(e) => {
                    const nextIsAdmin = e.target.checked;
                    setIsAdmin(nextIsAdmin);
                    if (nextIsAdmin) {
                      setApprovalStatus("Approved");
                      setApprovalSaved(false);
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900/20"
                />
                <label
                  htmlFor="user-admin-toggle"
                  className="text-sm font-semibold text-slate-700"
                >
                  Admin user
                </label>
              </div>
            </fieldset>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Primary phone
                </label>
                <input
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div className="md:col-span-2 mt-2 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Default delivery details</h3>
                <p className="mt-1 text-xs text-slate-500">Used for new orders. Existing orders keep their saved delivery details.</p>
              </div>
              <div>
                <label htmlFor="default-delivery-name" className="mb-1 block text-xs font-semibold text-slate-600">Delivery contact name (optional)</label>
                <input id="default-delivery-name" value={deliveryContactName} onChange={(e) => setDeliveryContactName(e.target.value)} maxLength={200} placeholder="Leave empty to use account name" className="w-full rounded-xl px-3 py-2 text-sm ring-1 ring-slate-200" />
              </div>
              <div>
                <label htmlFor="default-delivery-phone" className="mb-1 block text-xs font-semibold text-slate-600">Delivery phone (optional)</label>
                <input id="default-delivery-phone" type="tel" value={deliveryPhoneNumber} onChange={(e) => setDeliveryPhoneNumber(e.target.value)} maxLength={50} placeholder="Leave empty to use account phone" className="w-full rounded-xl px-3 py-2 text-sm ring-1 ring-slate-200" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Secondary phone
                </label>
                <input
                  type="text"
                  value={secondaryPhoneNumber}
                  onChange={(e) => setSecondaryPhoneNumber(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>

              <div className="md:col-span-2">
                <LocationFields value={{ address, googleMapsUrl: deliveryGoogleMapsUrl }} baseLocations={[infoBase]}
                  onChange={(field, value) => field === 'address' ? setAddress(value) : setDeliveryGoogleMapsUrl(value)}
                  disabled={isSaving} confirmedMapLocation={confirmedMapLocation} onConfirmMap={setConfirmedMapLocation} />
                {user?.updatedAt !== infoBase?.updatedAt && <p role="status" className="mt-3 text-sm text-amber-900">Client details changed elsewhere. Your draft has been kept.</p>}
                <button type="button" disabled={isSaving} className="mt-2 min-h-11 text-sm font-semibold text-indigo-700 underline" onClick={async () => {
                  if (hasInfoChanges && !window.confirm('Reload client details and discard your unsaved changes?')) return;
                  try { await refetchUser().unwrap(); setLoadedUserKey(''); }
                  catch { toast.error('Could not reload client details. Your draft has been kept.'); }
                }}>Reload client details</button>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="default-delivery-notes" className="mb-1 block text-xs font-semibold text-slate-600">
                  Internal delivery notes
                </label>
                <textarea
                  id="default-delivery-notes"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  rows={3}
                  placeholder="Optional notes for the Megadie team"
                  className="w-full resize-none rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onSaveUserInfo}
                disabled={!canUpdateInfo}
                className={[
                  "rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white",
                  canUpdateInfo
                    ? "hover:bg-blue-500"
                    : "cursor-not-allowed opacity-50",
                ].join(" ")}
              >
                {isSaving ? "Saving..." : "Update Info"}
              </button>

              {saved ? (
                <span className="text-xs font-semibold text-emerald-700">
                  Saved.
                </span>
              ) : null}
            </div>

            {saveError ? (
              <div className="mt-3">
                <ErrorMessage error={saveError} />
              </div>
            ) : null}
          </div>

          <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-900">Password</div>
            <div className="mt-1 text-xs text-slate-500">
              Set a new password for this user.
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  New password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Confirm password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={onUpdatePassword}
                disabled={!canUpdatePassword}
                className={[
                  "rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white",
                  canUpdatePassword
                    ? "hover:bg-blue-500"
                    : "cursor-not-allowed opacity-50",
                ].join(" ")}
              >
                {isUpdatingPassword ? "Updating..." : "Update Password"}
              </button>
              <span className="text-xs text-slate-500">
                Passwords must match and be at least 6 characters.
              </span>
            </div>

            {passwordError ? (
              <div className="mt-3">
                <ErrorMessage error={passwordError} />
              </div>
            ) : null}
          </div>
        </div>
      ) : activeTab === "approval" ? (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <div className="text-sm font-semibold text-slate-900">
            Approval Status
          </div>
          <div className="mt-1 text-sm text-slate-500">
            Approve, reject, or move this user back to pending.
          </div>

          <div className="mt-4 max-w-sm">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Current status
            </label>
            <select
              value={approvalStatus}
              onChange={(e) => {
                setApprovalStatus(e.target.value);
                setApprovalSaved(false);
              }}
              disabled={isAdmin}
              className={[
                "w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20",
                isAdmin ? "cursor-not-allowed bg-slate-50 text-slate-400" : "",
              ].join(" ")}
            >
              <option value="Approved">Approved</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
            {isAdmin ? (
              <div className="mt-1 text-xs text-slate-500">
                Admin accounts are always approved.
              </div>
            ) : null}
          </div>

          <div className="mt-4 max-w-2xl">
            <label
              htmlFor="user-admin-note"
              className="mb-1 block text-xs font-semibold text-slate-600"
            >
              Internal note
            </label>
            <textarea
              id="user-admin-note"
              rows={5}
              maxLength={MAX_ADMIN_NOTE_LENGTH}
              value={adminNote}
              onChange={(e) => {
                setAdminNote(e.target.value);
                setAdminNoteSaved(false);
              }}
              placeholder="Referred by Sarah, verified by phone, approved for beta access..."
              className="w-full rounded-xl bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
            />
            <div className="mt-1 text-right text-[11px] text-slate-400">
              {Math.max(0, MAX_ADMIN_NOTE_LENGTH - String(adminNote || "").length)} characters left
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onSaveAdminNote}
                disabled={!canSaveAdminNote}
                className={[
                  "rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white",
                  canSaveAdminNote
                    ? "hover:bg-slate-800"
                    : "cursor-not-allowed opacity-50",
                ].join(" ")}
              >
                {isSavingAdminNote ? "Saving..." : "Save Note"}
              </button>

              {adminNoteSaved ? (
                <span className="text-xs font-semibold text-emerald-700">
                  Saved.
                </span>
              ) : null}
            </div>

            {adminNoteError ? (
              <div className="mt-3">
                <ErrorMessage error={adminNoteError} />
              </div>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onUpdateApproval}
              disabled={!canUpdateApproval}
              className={[
                "rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white",
                canUpdateApproval
                  ? "hover:bg-blue-500"
                  : "cursor-not-allowed opacity-50",
              ].join(" ")}
            >
              {isUpdatingApproval ? "Saving..." : "Update Approval"}
            </button>

            {approvalSaved ? (
              <span className="text-xs font-semibold text-emerald-700">
                Saved.
              </span>
            ) : null}
          </div>

          {approvalError ? (
            <div className="mt-3">
              <ErrorMessage error={approvalError} />
            </div>
          ) : null}
        </div>
      ) : activeTab === "signup" ? (
        <SignupContextPanel audit={user.registrationAudit} />
      ) : (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                User Specific Pricing
              </div>
              <div className="mt-1 text-sm text-slate-500">
                Manage user-specific prices by rule.
              </div>
            </div>
            <Link
              to="/admin/price-rules"
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              Manage price rules
            </Link>
          </div>

          {isUserPricesLoading || isRulesLoading ? (
            <div className="mt-4">
              <Loader />
            </div>
          ) : null}

          {pricingError ? (
            <div className="mt-3">
              <ErrorMessage error={pricingError} />
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full table-fixed text-left text-sm">
              <thead className="text-xs font-semibold text-slate-500">
                <tr className="border-b border-slate-200">
                  <th className="w-[55%] py-2 pr-3">Price Rule</th>
                  <th className="w-[25%] py-2 pr-3">Unit Price</th>
                  <th className="w-[20%] py-2 pr-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {userPrices.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-4 text-sm text-slate-500"
                    >
                      No user prices yet.
                    </td>
                  </tr>
                ) : (
                  userPrices.map((row) => {
                    const isEditing = activeEditRowId === row._id;
                    const editPrice = parsePrice(editPriceStr);
                    return (
                      <tr key={row._id} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 text-xs font-semibold text-slate-900">
                          {row.priceRule}
                        </td>
                        <td className="py-3 pr-3">
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={editPriceStr}
                              onChange={(e) => setEditPriceStr(e.target.value)}
                              className="w-24 rounded-xl bg-white px-2 py-1.5 text-sm text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                            />
                          ) : (
                            <span className="tabular-nums text-slate-900">
                              {Number(row.unitPrice).toFixed(2)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSaveEdit(row)}
                                disabled={isPricingBusy || editPrice == null}
                                className={[
                                  "rounded-lg px-2.5 py-1 text-xs font-semibold",
                                  isPricingBusy || editPrice == null
                                    ? "cursor-not-allowed bg-slate-200 text-slate-400"
                                    : "bg-slate-900 text-white hover:bg-slate-800",
                                ].join(" ")}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={onCancelEdit}
                                disabled={isPricingBusy}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onStartEdit(row)}
                                disabled={isPricingBusy}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeletePrice(row)}
                                disabled={isPricingBusy}
                                className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <div className="text-xs font-semibold text-slate-700">
              Add price
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={activeNewRule}
                onChange={(e) => setNewRule(e.target.value)}
                className="min-w-[220px] rounded-xl bg-white px-2 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                disabled={isPricingBusy || availableRules.length === 0}
              >
                <option value="">Select price rule</option>
                {availableRules.map((rule) => (
                  <option key={rule.code} value={rule.code}>
                    {rule.code}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="0"
                step="0.01"
                value={newPriceStr}
                onChange={(e) => setNewPriceStr(e.target.value)}
                placeholder="0.00"
                className="w-28 rounded-xl bg-white px-2 py-2 text-xs text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                disabled={isPricingBusy || availableRules.length === 0}
              />

              <button
                type="button"
                onClick={onAddPrice}
                disabled={
                  isPricingBusy ||
                  !activeNewRule ||
                  newPrice == null
                }
                className={[
                  "rounded-xl px-3 py-2 text-xs font-semibold text-white",
                  isPricingBusy ||
                  !activeNewRule ||
                  newPrice == null
                    ? "cursor-not-allowed bg-slate-300"
                    : "bg-slate-900 hover:bg-slate-800",
                ].join(" ")}
              >
                Add Price
              </button>
            </div>

            {!isRulesLoading &&
            !isUserPricesLoading &&
            availableRules.length === 0 ? (
              <div className="mt-2 text-xs text-slate-500">
                All price rules are already assigned.
              </div>
            ) : null}
          </div>
        </div>
      )}

      <ApproveUserModal
        open={approvalModalOpen}
        user={user}
        note={approvalModalNote}
        onNoteChange={setApprovalModalNote}
        onClose={closeApprovalModal}
        onSubmit={onConfirmApproval}
        isSaving={isUpdatingApproval}
        error={approvalError}
      />
    </div>
  );
}
