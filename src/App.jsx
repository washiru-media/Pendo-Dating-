import React, { useEffect, useRef, useState } from "react";
import { supabase, supabaseConfigured } from "./lib/supabase";

const PHOTO_BUCKET = "profile-photos";
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

function formatLastSeen(timestamp) {
  if (!timestamp) return "Last seen recently";

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "Last seen recently";

  const now = Date.now();
  const elapsed = Math.max(0, now - date.getTime());
  const minutes = Math.floor(elapsed / 60000);

  if (minutes < 1) return "Last seen just now";
  if (minutes < 60) return `Last seen ${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;

  return `Last seen ${date.toLocaleDateString([], {
    day: "numeric",
    month: "short"
  })}`;
}

export default function App() {
  const [mode, setMode] = useState("signup");
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  // Public runtime settings used to enforce platform-wide feature controls.
  const [runtimeSettings, setRuntimeSettings] = useState(null);
  const [runtimeSettingsLoading, setRuntimeSettingsLoading] = useState(true);
  const [runtimeSettingsError, setRuntimeSettingsError] = useState("");


  // Discovery feed state
  const [members, setMembers] = useState([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [discoveryMode, setDiscoveryMode] = useState("discover");
  const [discoveryFilters, setDiscoveryFilters] = useState({
    gender: "",
    country: "",
    city: "",
    minAge: "18",
    maxAge: "100",
    interest: ""
  });
  const [likingMemberIds, setLikingMemberIds] = useState([]);
  const [passedMemberIds, setPassedMemberIds] = useState([]);

  // Messaging state
  const [conversations, setConversations] = useState([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageDraft, setMessageDraft] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messagingError, setMessagingError] = useState("");
  const [onlineMemberIds, setOnlineMemberIds] = useState([]);
  const [otherMemberTyping, setOtherMemberTyping] = useState(false);
  const typingChannelRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const incomingTypingTimeoutRef = useRef(null);
  const lastTypingBroadcastRef = useRef(0);

  // Notifications state
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  // Administrator dashboard state
  const [adminStats, setAdminStats] = useState(null);
  const [adminCheck, setAdminCheck] = useState("checking");
  const [adminMembers, setAdminMembers] = useState([]);
  const [adminMemberSearch, setAdminMemberSearch] = useState("");
  const [adminMemberStatus, setAdminMemberStatus] = useState("all");
  const [adminMembersLoading, setAdminMembersLoading] = useState(false);
  const [adminMembersError, setAdminMembersError] = useState("");
  const [adminMembersOffset, setAdminMembersOffset] = useState(0);
  const [adminMembersHasMore, setAdminMembersHasMore] = useState(false);
  const [adminMemberActionId, setAdminMemberActionId] = useState(null);
  const ADMIN_MEMBERS_PAGE_SIZE = 20;

  const [adminReports, setAdminReports] = useState([]);
  const [adminReportStatus, setAdminReportStatus] = useState("all");
  const [adminReportsLoading, setAdminReportsLoading] = useState(false);
  const [adminReportsError, setAdminReportsError] = useState("");
  const [adminReportsOffset, setAdminReportsOffset] = useState(0);
  const [adminReportsHasMore, setAdminReportsHasMore] = useState(false);
  const [adminReportDrafts, setAdminReportDrafts] = useState({});
  const [adminReportActionId, setAdminReportActionId] = useState(null);
  const ADMIN_REPORTS_PAGE_SIZE = 20;

  // Platform settings state
  const [adminSettings, setAdminSettings] = useState({});
  const [adminSettingsLoading, setAdminSettingsLoading] = useState(false);
  const [adminSettingsError, setAdminSettingsError] = useState("");
  const [adminSettingsMessage, setAdminSettingsMessage] = useState("");
  const [adminSettingSaving, setAdminSettingSaving] = useState("");
  const [adminSettingsLoaded, setAdminSettingsLoaded] = useState(false);


  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    birthDate: "",
    country: "",
    city: "",
    gender: "",
    bio: "",
    interests: ""
  });

  async function loadRuntimeSettings() {
    const { data, error: settingsError } = await supabase.rpc("pendo_get_runtime_settings");
    if (settingsError) {
      setRuntimeSettingsError(settingsError.message || "Platform settings could not be loaded.");
      setRuntimeSettingsLoading(false);
      return;
    }
    setRuntimeSettings(data || {});
    setRuntimeSettingsError("");
    setRuntimeSettingsLoading(false);
  }

  useEffect(() => {
    let active = true;
    async function refreshRuntimeSettings() {
      const { data, error: settingsError } = await supabase.rpc("pendo_get_runtime_settings");
      if (!active) return;
      if (settingsError) {
        setRuntimeSettingsError(settingsError.message || "Platform settings could not be loaded.");
      } else {
        setRuntimeSettings(data || {});
        setRuntimeSettingsError("");
      }
      setRuntimeSettingsLoading(false);
    }
    refreshRuntimeSettings();
    const refreshInterval = window.setInterval(refreshRuntimeSettings, 30000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) loadProfile(data.session.user.id);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
        if (currentSession) {
          loadProfile(currentSession.user.id);
        } else {
          setProfile(null);
        }
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!runtimeSettingsLoading && runtimeSettings?.registrations_enabled === false && mode === "signup") {
      setMode("login");
    }
  }, [runtimeSettingsLoading, runtimeSettings?.registrations_enabled, mode]);

  useEffect(() => {
    let active = true;

    async function checkAdminAccess() {
      if (!session?.user?.id) {
        setAdminStats(null);
        setAdminCheck("signed-out");
        return;
      }

      setAdminCheck("checking");

      const { data, error: rpcError } = await supabase.rpc(
        "pendo_admin_dashboard_stats"
      );

      if (!active) return;

      if (rpcError) {
        setAdminStats(null);
        setAdminCheck("denied");
        return;
      }

      setAdminStats(data);
      setAdminCheck("admin");
    }

    checkAdminAccess();

    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  async function loadAdminMembers({ offset = 0, append = false } = {}) {
    if (adminCheck !== "admin") return;

    setAdminMembersLoading(true);
    setAdminMembersError("");

    const { data, error } = await supabase.rpc("pendo_admin_list_members", {
      p_search: adminMemberSearch.trim() || null,
      p_status: adminMemberStatus,
      p_limit: ADMIN_MEMBERS_PAGE_SIZE + 1,
      p_offset: offset
    });

    setAdminMembersLoading(false);

    if (error) {
      setAdminMembersError(error.message || "Could not load members.");
      return;
    }

    const rows = data || [];
    setAdminMembersHasMore(rows.length > ADMIN_MEMBERS_PAGE_SIZE);
    const page = rows.slice(0, ADMIN_MEMBERS_PAGE_SIZE);
    setAdminMembers(current => append ? [...current, ...page] : page);
    setAdminMembersOffset(offset + page.length);
  }

  async function updateAdminMemberStatus(member) {
    const nextStatus = !member.is_active;
    const action = nextStatus ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${member.display_name || "this member"}'s profile?`)) {
      return;
    }

    setAdminMemberActionId(member.id);
    setAdminMembersError("");

    const { error } = await supabase.rpc("pendo_admin_set_member_status", {
      p_member_id: member.id,
      p_is_active: nextStatus
    });

    setAdminMemberActionId(null);

    if (error) {
      setAdminMembersError(error.message || `Could not ${action} member.`);
      return;
    }

    setAdminMembers(current =>
      current.map(item => item.id === member.id
        ? { ...item, is_active: nextStatus }
        : item
      )
    );
    setAdminStats(current => current ? {
      ...current,
      active_members: Math.max(0, Number(current.active_members || 0) + (nextStatus ? 1 : -1))
    } : current);
  }

  async function loadAdminReports({ offset = 0, append = false } = {}) {
    if (adminCheck !== "admin") return;

    setAdminReportsLoading(true);
    setAdminReportsError("");

    const { data, error } = await supabase.rpc("pendo_admin_list_reports", {
      p_status: adminReportStatus,
      p_limit: ADMIN_REPORTS_PAGE_SIZE + 1,
      p_offset: offset
    });

    setAdminReportsLoading(false);

    if (error) {
      setAdminReportsError(error.message || "Could not load reports.");
      return;
    }

    const rows = data || [];
    setAdminReportsHasMore(rows.length > ADMIN_REPORTS_PAGE_SIZE);
    const page = rows.slice(0, ADMIN_REPORTS_PAGE_SIZE);
    setAdminReports(current => append ? [...current, ...page] : page);
    setAdminReportsOffset(offset + page.length);

    setAdminReportDrafts(current => {
      const next = { ...current };
      page.forEach(report => {
        if (!next[report.id]) {
          next[report.id] = {
            status: report.status || "pending",
            notes: report.review_notes || ""
          };
        }
      });
      return next;
    });
  }

  async function saveAdminReportReview(report) {
    const draft = adminReportDrafts[report.id] || {
      status: report.status || "pending",
      notes: report.review_notes || ""
    };

    if (!window.confirm(`Save this report as "${draft.status.replace("_", " ")}"?`)) {
      return;
    }

    setAdminReportActionId(report.id);
    setAdminReportsError("");

    const { error } = await supabase.rpc("pendo_admin_review_report", {
      p_report_id: report.id,
      p_status: draft.status,
      p_review_notes: draft.notes
    });

    setAdminReportActionId(null);

    if (error) {
      setAdminReportsError(error.message || "Could not save the report review.");
      return;
    }

    await loadAdminReports({ offset: 0, append: false });
    setAdminReportsOffset(0);
  }

  useEffect(() => {
    if (adminCheck === "admin") {
      setAdminReportsOffset(0);
      setAdminReports([]);
      setAdminReportDrafts({});
      loadAdminReports({ offset: 0, append: false });
    } else {
      setAdminReports([]);
      setAdminReportDrafts({});
    }
  }, [adminCheck, adminReportStatus]);

  useEffect(() => {
    if (adminCheck === "admin") {
      setAdminMembersOffset(0);
      loadAdminMembers({ offset: 0, append: false });
    } else {
      setAdminMembers([]);
    }
  }, [adminCheck, adminMemberStatus]);

  async function loadAdminSettings() {
    if (adminCheck !== "admin") return;

    setAdminSettingsLoading(true);
    setAdminSettingsError("");
    setAdminSettingsMessage("");

    const { data, error } = await supabase.rpc("pendo_admin_get_settings");

    setAdminSettingsLoading(false);

    if (error) {
      setAdminSettingsError(error.message || "Could not load platform settings.");
      return;
    }

    const nextSettings = {};
    (data || []).forEach(item => {
      nextSettings[item.setting_key] = item.setting_value;
    });
    setAdminSettings(nextSettings);
    setAdminSettingsLoaded(true);
  }

  async function saveAdminSetting(settingKey) {
    const settingValue = adminSettings[settingKey];
    if (settingValue === undefined || settingValue === null) {
      setAdminSettingsError("A setting value is required.");
      return;
    }

    if (settingKey === "platform_name" && String(settingValue).trim().length < 2) {
      setAdminSettingsError("Platform name must contain at least 2 characters.");
      return;
    }
    if (settingKey === "minimum_age" &&
        (!Number.isInteger(Number(settingValue)) || Number(settingValue) < 18 || Number(settingValue) > 100)) {
      setAdminSettingsError("Minimum age must be a whole number between 18 and 100.");
      return;
    }
    if (settingKey === "support_email" && String(settingValue).length > 254) {
      setAdminSettingsError("Support email is too long.");
      return;
    }

    const confirmed = window.confirm(
      settingKey === "maintenance_mode" && settingValue === true
        ? "Enable maintenance mode? Members may be unable to use the platform."
        : `Save the "${settingKey.replaceAll("_", " ")}" setting?`
    );
    if (!confirmed) return;

    setAdminSettingSaving(settingKey);
    setAdminSettingsError("");
    setAdminSettingsMessage("");

    let valueToSave = settingValue;
    if (settingKey === "minimum_age") valueToSave = Number(settingValue);
    if (settingKey === "platform_name" || settingKey === "support_email") {
      valueToSave = String(settingValue).trim();
    }

    const { error } = await supabase.rpc("pendo_admin_update_setting", {
      p_setting_key: settingKey,
      p_setting_value: valueToSave
    });

    setAdminSettingSaving("");

    if (error) {
      setAdminSettingsError(error.message || "Could not save this setting.");
      return;
    }

    setAdminSettings(current => ({ ...current, [settingKey]: valueToSave }));
    await loadRuntimeSettings();
    setAdminSettingsMessage(`${settingKey.replaceAll("_", " ")} saved successfully.`);
  }

  useEffect(() => {
    if (adminCheck === "admin") {
      loadAdminSettings();
    } else {
      setAdminSettings({});
      setAdminSettingsLoaded(false);
    }
  }, [adminCheck]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  useEffect(() => {
    if (session?.user?.id) {
      loadDiscovery("discover");
      loadConversations(session.user.id);
    } else {
      setMembers([]);
      setConversations([]);
      setSelectedConversation(null);
      setChatMessages([]);
    }
  }, [session?.user?.id]);

  // Load this member's notifications and keep the list synchronized in real time.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || !supabase) {
      setNotifications([]);
      setNotificationsOpen(false);
      return;
    }

    loadNotifications(userId);

    const channel = supabase
      .channel(`pendo-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`
        },
        () => loadNotifications(userId)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  // Track connected members with Supabase Realtime Presence.
  // Refresh this member's last-seen timestamp while the app is visible.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || !supabase) {
      setOnlineMemberIds([]);
      return;
    }

    let active = true;
    const presenceChannel = supabase.channel("pendo-presence-global", {
      config: { presence: { key: userId } }
    });

    const syncOnlineMembers = () => {
      if (!active) return;

      const presenceState = presenceChannel.presenceState();
      const memberIds = Object.values(presenceState)
        .flat()
        .map(entry => entry?.user_id)
        .filter(Boolean);

      setOnlineMemberIds([...new Set(memberIds)]);
    };

    presenceChannel
      .on("presence", { event: "sync" }, syncOnlineMembers)
      .on("presence", { event: "join" }, syncOnlineMembers)
      .on("presence", { event: "leave" }, syncOnlineMembers)
      .subscribe(async status => {
        if (status === "SUBSCRIBED") {
          await presenceChannel.track({
            user_id: userId,
            online_at: new Date().toISOString()
          });
          syncOnlineMembers();
        }
      });

    const updateLastSeen = async () => {
      if (document.visibilityState !== "visible") return;

      const { error: presenceError } = await supabase.rpc(
        "pendo_update_last_seen"
      );

      if (presenceError) {
        console.warn("Pendo last-seen update failed:", presenceError.message);
      }
    };

    updateLastSeen();
    const heartbeat = window.setInterval(updateLastSeen, 60000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") updateLastSeen();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      supabase.removeChannel(presenceChannel);
      setOnlineMemberIds(previous => previous.filter(id => id !== userId));
    };
  }, [session?.user?.id]);

  // Broadcast typing state privately within the selected conversation.
  useEffect(() => {
    const userId = session?.user?.id;
    const conversationId = selectedConversation?.id;

    if (!userId || !conversationId || !supabase) {
      typingChannelRef.current = null;
      setOtherMemberTyping(false);
      return;
    }

    let active = true;
    const typingChannel = supabase
      .channel(`pendo-typing-${conversationId}`, {
        config: { broadcast: { self: false } }
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!active || !payload || payload.user_id === userId) return;

        setOtherMemberTyping(Boolean(payload.is_typing));

        if (payload.is_typing) {
          if (incomingTypingTimeoutRef.current) {
            window.clearTimeout(incomingTypingTimeoutRef.current);
          }

          incomingTypingTimeoutRef.current = window.setTimeout(() => {
            if (active) setOtherMemberTyping(false);
          }, 4000);
        }
      })
      .subscribe();

    typingChannelRef.current = typingChannel;

    return () => {
      active = false;
      if (incomingTypingTimeoutRef.current) {
        window.clearTimeout(incomingTypingTimeoutRef.current);
        incomingTypingTimeoutRef.current = null;
      }
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      typingChannelRef.current = null;
      setOtherMemberTyping(false);
      supabase.removeChannel(typingChannel);
    };
  }, [session?.user?.id, selectedConversation?.id]);

  async function broadcastTyping(isTyping) {
    const channel = typingChannelRef.current;
    const userId = session?.user?.id;

    if (!channel || !userId || channel.state !== "joined") return;

    const now = Date.now();
    if (isTyping && now - lastTypingBroadcastRef.current < 1200) return;

    if (isTyping) lastTypingBroadcastRef.current = now;

    try {
      await channel.send({
        type: "broadcast",
        event: "typing",
        payload: {
          user_id: userId,
          is_typing: isTyping
        }
      });
    } catch (broadcastError) {
      console.warn("Pendo typing indicator broadcast failed:", broadcastError);
    }
  }

  function handleMessageDraftChange(value) {
    setMessageDraft(value);

    if (!value.trim()) {
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      broadcastTyping(false);
      return;
    }

    broadcastTyping(true);

    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = window.setTimeout(() => {
      broadcastTyping(false);
    }, 1600);
  }

  // Subscribe to new messages in the currently open conversation.
  useEffect(() => {
    if (!session?.user?.id || !selectedConversation?.id) return;

    const channel = supabase
      .channel(`pendo-chat-${selectedConversation.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${selectedConversation.id}`
        },
        () => {
          loadMessages(selectedConversation);
          loadConversations(session.user.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, selectedConversation?.id]);

  async function loadProfile(userId) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, bio, gender, country, city, interests, avatar_path, is_active")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      setError(error.message);
      return;
    }

    setProfile(data);
  }

  async function loadDiscovery(mode = discoveryMode) {
    if (!session?.user?.id) return;
    if (runtimeSettings?.discovery_enabled === false) {
      setMembers([]);
      setDiscoveryError("Member discovery is temporarily disabled by the platform administrator.");
      setDiscoveryLoading(false);
      return;
    }

    setDiscoveryLoading(true);
    setDiscoveryError("");
    setDiscoveryMode(mode);
    setPassedMemberIds([]);

    const { data, error } = await supabase.rpc("pendo_discover_members", {
      p_gender: discoveryFilters.gender || null,
      p_country: discoveryFilters.country.trim() || null,
      p_city: discoveryFilters.city.trim() || null,
      p_min_age: Number.parseInt(discoveryFilters.minAge, 10) || 18,
      p_max_age: Number.parseInt(discoveryFilters.maxAge, 10) || 100,
      p_interest: discoveryFilters.interest.trim() || null,
      p_who_likes_you: mode === "likes",
      p_limit: 20,
      p_offset: 0
    });

    if (error) {
      setMembers([]);
      setDiscoveryError(error.message || "Could not load member discovery.");
    } else {
      setMembers(data || []);
    }

    setDiscoveryLoading(false);
  }

  async function toggleLike(member) {
    if (!session?.user?.id || !member?.member_id) return;
    if (runtimeSettings?.likes_enabled === false && !member.has_liked_them) {
      setDiscoveryError("Sending likes is temporarily disabled by the platform administrator.");
      return;
    }

    const memberId = member.member_id;
    if (likingMemberIds.includes(memberId)) return;

    setLikingMemberIds(previous => [...previous, memberId]);
    setDiscoveryError("");

    try {
      if (member.has_liked_them) {
        const { error: deleteError } = await supabase
          .from("likes")
          .delete()
          .eq("liker_id", session.user.id)
          .eq("liked_id", memberId);

        if (deleteError) throw deleteError;
      } else {
        const { error: insertError } = await supabase
          .from("likes")
          .insert({
            liker_id: session.user.id,
            liked_id: memberId
          });

        if (insertError) {
          // A duplicate like may occur if the same action is submitted twice.
          if (insertError.code !== "23505") throw insertError;
        }
      }

      await loadDiscovery(discoveryMode);
    } catch (err) {
      setDiscoveryError(
        err.message || "Your like could not be saved. Please try again."
      );
    } finally {
      setLikingMemberIds(previous => previous.filter(id => id !== memberId));
    }
  }

  async function loadNotifications(userId = session?.user?.id) {
    if (!userId || !supabase) return;

    setNotificationsLoading(true);
    setNotificationsError("");

    try {
      const { data, error: notificationError } = await supabase
        .from("notifications")
        .select("id, user_id, actor_id, type, title, body, data, is_read, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(40);

      if (notificationError) throw notificationError;

      const rows = data || [];
      const actorIds = [...new Set(rows.map(item => item.actor_id).filter(Boolean))];
      let actorMap = new Map();

      if (actorIds.length) {
        const { data: actors, error: actorsError } = await supabase
          .from("profiles")
          .select("id, display_name")
          .in("id", actorIds);

        if (actorsError) throw actorsError;
        actorMap = new Map((actors || []).map(actor => [actor.id, actor.display_name]));
      }

      setNotifications(rows.map(item => ({
        ...item,
        actorName: actorMap.get(item.actor_id) || "A Pendo member"
      })));
    } catch (err) {
      setNotificationsError(err.message || "Notifications could not be loaded.");
    } finally {
      setNotificationsLoading(false);
    }
  }

  async function markNotificationRead(notificationId) {
    const userId = session?.user?.id;
    if (!userId || !notificationId) return;

    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .eq("user_id", userId);

    if (updateError) {
      setNotificationsError(updateError.message || "Could not update notification.");
      return;
    }

    setNotifications(previous => previous.map(item =>
      item.id === notificationId ? { ...item, is_read: true } : item
    ));
  }

  async function markAllNotificationsRead() {
    const userId = session?.user?.id;
    if (!userId) return;

    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    if (updateError) {
      setNotificationsError(updateError.message || "Could not mark notifications as read.");
      return;
    }

    setNotifications(previous => previous.map(item => ({ ...item, is_read: true })));
  }

  async function loadConversations(userId = session?.user?.id) {
    if (!userId) return;

    setConversationsLoading(true);
    setMessagingError("");

    try {
      const { data: rows, error: conversationsError } = await supabase
        .from("conversations")
        .select("id, user_a, user_b, created_at")
        .or(`user_a.eq.${userId},user_b.eq.${userId}`)
        .order("created_at", { ascending: false });

      if (conversationsError) throw conversationsError;

      const conversationRows = rows || [];
      if (conversationRows.length === 0) {
        setConversations([]);
        return;
      }

      const otherIds = [...new Set(conversationRows.map(row =>
        row.user_a === userId ? row.user_b : row.user_a
      ))];

      const { data: otherProfiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_path, country, city, last_seen_at")
        .in("id", otherIds);

      if (profilesError) throw profilesError;

      const profileMap = new Map((otherProfiles || []).map(item => [item.id, item]));

      const { data: recentMessages, error: recentError } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, body, created_at, read_at")
        .in("conversation_id", conversationRows.map(row => row.id))
        .order("created_at", { ascending: false });

      if (recentError) throw recentError;

      const latestByConversation = new Map();
      const unreadByConversation = new Map();

      (recentMessages || []).forEach(item => {
        if (!latestByConversation.has(item.conversation_id)) {
          latestByConversation.set(item.conversation_id, item);
        }
        if (item.sender_id !== userId && !item.read_at) {
          unreadByConversation.set(
            item.conversation_id,
            (unreadByConversation.get(item.conversation_id) || 0) + 1
          );
        }
      });

      setConversations(conversationRows.map(row => {
        const otherId = row.user_a === userId ? row.user_b : row.user_a;
        return {
          ...row,
          otherMember: profileMap.get(otherId) || {
            id: otherId,
            display_name: "Pendo member",
            avatar_path: null
          },
          lastMessage: latestByConversation.get(row.id) || null,
          unreadCount: unreadByConversation.get(row.id) || 0
        };
      }).sort((a, b) => {
        const aDate = a.lastMessage?.created_at || a.created_at;
        const bDate = b.lastMessage?.created_at || b.created_at;
        return new Date(bDate) - new Date(aDate);
      }));
    } catch (err) {
      setMessagingError(err.message || "Your conversations could not be loaded.");
    } finally {
      setConversationsLoading(false);
    }
  }

  async function loadMessages(conversation) {
    if (!conversation?.id) return;

    setMessagesLoading(true);
    setMessagingError("");

    try {
      const { data, error: messagesError } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, body, created_at, read_at")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true });

      if (messagesError) throw messagesError;
      setChatMessages(data || []);

      const { error: readError } = await supabase.rpc("mark_messages_read", {
        p_conversation_id: conversation.id
      });
      if (readError) throw readError;

      setChatMessages(previous => previous.map(item =>
        item.sender_id !== session.user.id && !item.read_at
          ? { ...item, read_at: new Date().toISOString() }
          : item
      ));
      await loadConversations(session.user.id);
    } catch (err) {
      setMessagingError(err.message || "Messages could not be loaded.");
    } finally {
      setMessagesLoading(false);
    }
  }

  async function openConversation(conversation) {
    setInboxOpen(true);
    setOtherMemberTyping(false);
    setMessageDraft("");
    setSelectedConversation(conversation);
    setChatMessages([]);
    await loadMessages(conversation);
  }

  async function sendChatMessage(event) {
    event.preventDefault();
    if (runtimeSettings?.messaging_enabled === false) {
      setMessagingError("Messaging is temporarily disabled by the platform administrator.");
      return;
    }
    const body = messageDraft.trim();

    if (!body || !selectedConversation?.id || !session?.user?.id || sendingMessage) {
      return;
    }

    setSendingMessage(true);
    setMessagingError("");
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    broadcastTyping(false);

    try {
      const { error: sendError } = await supabase
        .from("messages")
        .insert({
          conversation_id: selectedConversation.id,
          sender_id: session.user.id,
          body
        });

      if (sendError) throw sendError;

      setMessageDraft("");
      await loadMessages(selectedConversation);
      await loadConversations(session.user.id);
    } catch (err) {
      setMessagingError(err.message || "Your message could not be sent.");
    } finally {
      setSendingMessage(false);
    }
  }

  function updateDiscoveryFilter(event) {
    const { name, value } = event.target;
    setDiscoveryFilters(previous => ({
      ...previous,
      [name]: value
    }));
  }

  function updateField(event) {
    setForm(previous => ({
      ...previous,
      [event.target.name]: event.target.value
    }));
  }

  function handlePhotoSelection(event) {
    setError("");
    setMessage("");

    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setPhotoFile(null);
      setPhotoPreview("");
      setError("Please choose a JPG, PNG or WEBP image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setPhotoFile(null);
      setPhotoPreview("");
      setError("Your profile photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function getProfilePhotoUrl(path) {
    if (!path) return "";
    if (path.startsWith("http://") || path.startsWith("https://")) return path;

    const { data } = supabase.storage
      .from(PHOTO_BUCKET)
      .getPublicUrl(path);

    return data.publicUrl;
  }

  async function uploadProfilePhoto() {
    if (!session?.user?.id || !photoFile) {
      setError("Choose a photo before uploading.");
      return;
    }

    setPhotoLoading(true);
    setError("");
    setMessage("");

    const extension = photoFile.name.split(".").pop()?.toLowerCase() || "jpg";
    const safeExtension = ["jpg", "jpeg", "png", "webp"].includes(extension)
      ? extension
      : "jpg";
    const filePath = `${session.user.id}/${crypto.randomUUID()}.${safeExtension}`;

    try {
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(filePath, photoFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: photoFile.type
        });

      if (uploadError) throw uploadError;

      const previousPath = profile?.avatar_path || null;
      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({
          avatar_path: filePath,
          updated_at: new Date().toISOString()
        })
        .eq("id", session.user.id)
        .select("id, display_name, bio, gender, country, city, interests, avatar_path, is_active")
        .single();

      if (updateError) {
        await supabase.storage.from(PHOTO_BUCKET).remove([filePath]);
        throw updateError;
      }

      setProfile(updatedProfile);
      setPhotoFile(null);
      setPhotoPreview("");
      setMessage("Your profile photo has been uploaded.");

      if (previousPath && !previousPath.startsWith("http")) {
        await supabase.storage.from(PHOTO_BUCKET).remove([previousPath]);
      }
    } catch (err) {
      setError(err.message || "Your photo could not be uploaded.");
    } finally {
      setPhotoLoading(false);
    }
  }

  async function removeProfilePhoto() {
    if (!session?.user?.id || !profile?.avatar_path) return;

    setPhotoLoading(true);
    setError("");
    setMessage("");

    const previousPath = profile.avatar_path;

    try {
      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({
          avatar_path: null,
          updated_at: new Date().toISOString()
        })
        .eq("id", session.user.id)
        .select("id, display_name, bio, gender, country, city, interests, avatar_path, is_active")
        .single();

      if (updateError) throw updateError;

      setProfile(updatedProfile);

      if (!previousPath.startsWith("http")) {
        const { error: deleteError } = await supabase.storage
          .from(PHOTO_BUCKET)
          .remove([previousPath]);

        if (deleteError) {
          setMessage("Your profile photo was removed from your profile, but its stored file could not be deleted.");
        } else {
          setMessage("Your profile photo has been removed.");
        }
      } else {
        setMessage("Your profile photo has been removed.");
      }
    } catch (err) {
      setError(err.message || "Your profile photo could not be removed.");
    } finally {
      setPhotoLoading(false);
    }
  }

  function calculateAge(dateString) {
    const birth = new Date(dateString);
    const today = new Date();

    let age = today.getFullYear() - birth.getFullYear();
    const monthDifference = today.getMonth() - birth.getMonth();

    if (
      monthDifference < 0 ||
      (monthDifference === 0 && today.getDate() < birth.getDate())
    ) {
      age--;
    }

    return age;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (!supabaseConfigured) {
        throw new Error("Supabase environment variables are not configured.");
      }

      if (mode === "signup") {
        if (runtimeSettingsLoading) {
          throw new Error("Platform settings are still loading. Please try again.");
        }
        if (runtimeSettings?.registrations_enabled === false) {
          throw new Error("New registrations are temporarily disabled. Please try again later.");
        }
        if (runtimeSettings?.maintenance_mode === true) {
          throw new Error("New registrations are unavailable during platform maintenance.");
        }
        const configuredMinimumAge = Number(runtimeSettings?.minimum_age || 18);
        if (calculateAge(form.birthDate) < configuredMinimumAge) {
          throw new Error(`Pendo Dating is only available to members aged ${configuredMinimumAge} and above.`);
        }

        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: {
              display_name: form.name.trim(),
              birth_date: form.birthDate
            },
            emailRedirectTo: window.location.origin
          }
        });

        if (error) throw error;

        if (data.session) {
          setSession(data.session);
          await loadProfile(data.user.id);
          setMessage("Your account has been created successfully.");
        } else {
          setMessage("Registration successful. Please check your email to verify your account.");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password
        });

        if (error) throw error;

        setSession(data.session);
        await loadProfile(data.user.id);
        setMessage("Welcome back!");
      }
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const payload = {
      display_name: form.name.trim() || profile?.display_name || "",
      bio: form.bio,
      gender: form.gender || null,
      country: form.country,
      city: form.city,
      interests: form.interests
        .split(",")
        .map(item => item.trim())
        .filter(Boolean),
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", session.user.id);

      if (error) throw error;

      await loadProfile(session.user.id);
      setEditProfileOpen(false);
      setMessage("Your profile has been updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview("");
    setPhotoFile(null);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setConversations([]);
    setSelectedConversation(null);
    setChatMessages([]);
    setMode("login");
    setMessage("You have signed out.");
  }

  function openProfileEditor() {
    setForm(previous => ({
      ...previous,
      name: profile?.display_name || "",
      gender: profile?.gender || "",
      country: profile?.country || "",
      city: profile?.city || "",
      bio: profile?.bio || "",
      interests: (profile?.interests || []).join(", ")
    }));
    setError("");
    setMessage("");
    setEditProfileOpen(true);
  }

  const currentPhoto = photoPreview || getProfilePhotoUrl(profile?.avatar_path);

  if (!supabaseConfigured) {
    return (
      <main className="app-shell">
        <section className="auth-card">
          <h1>Pendo <span>Dating</span></h1>
          <p>Supabase configuration is required before the application can connect.</p>
          <p>Please configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your deployment environment.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
        :root { color-scheme: dark; --pendo-rose:#f04470; --pendo-wine:#741b3b; --pendo-gold:#e7bd85; --pendo-ink:#09070b; }
        * { box-sizing:border-box; }
        html { scroll-behavior:smooth; }
        body { margin:0; background:#09070b; }
        .app-shell {
          min-height:100vh; padding:0 clamp(14px,3vw,42px) 34px !important;
          color:#fff !important; font-family:'DM Sans',sans-serif !important;
          background:
            radial-gradient(ellipse at 12% 0%,rgba(160,31,72,.32),transparent 36%),
            radial-gradient(ellipse at 88% 18%,rgba(105,26,58,.22),transparent 34%),
            linear-gradient(145deg,#100910 0%,#09070b 58%,#140912 100%) !important;
          overflow:hidden;
        }
        .navbar {
          position:sticky; top:0; z-index:30; width:100%; max-width:1440px; margin:0 auto 28px !important;
          padding:18px clamp(4px,1.5vw,20px) !important; display:flex; align-items:center; justify-content:space-between;
          background:rgba(12,8,13,.78); backdrop-filter:blur(18px); border-bottom:1px solid rgba(255,255,255,.08);
        }
        .brand { font-family:'Manrope',sans-serif !important; font-size:clamp(1.45rem,3vw,2rem) !important; font-weight:800 !important; letter-spacing:-1.5px; color:#fff !important; text-decoration:none; }
        .brand span { color:#f04470 !important; }
        .nav-tagline { color:#c7aab5 !important; font-size:.86rem; }
        .profile-card {
          width:min(100%,1440px) !important; margin:0 auto !important; padding:clamp(18px,3vw,34px) !important;
          border:1px solid rgba(255,255,255,.09) !important; border-radius:28px !important;
          background:linear-gradient(145deg,rgba(34,19,30,.94),rgba(13,10,16,.96)) !important;
          box-shadow:0 28px 90px rgba(0,0,0,.42),inset 0 1px rgba(255,255,255,.05);
          animation:pendoRise .7s cubic-bezier(.2,.75,.25,1) both;
        }
        .profile-card > h1 { font-family:'Manrope',sans-serif !important; font-size:clamp(1.8rem,4vw,3rem) !important; letter-spacing:-1.5px; margin:8px 0 !important; }
        .eyebrow { color:#f28ba6 !important; letter-spacing:2px !important; font-size:.68rem !important; font-weight:800 !important; }
        .subtitle { color:#bcaab4 !important; }
        .profile-card section[aria-label] {
          border:1px solid rgba(255,255,255,.085) !important; border-radius:22px !important;
          background:linear-gradient(135deg,rgba(255,255,255,.055),rgba(255,255,255,.018)) !important;
          box-shadow:0 16px 44px rgba(0,0,0,.16); backdrop-filter:blur(12px);
          transition:border-color .3s ease,transform .3s ease,box-shadow .3s ease;
        }
        .profile-card section[aria-label]:hover { border-color:rgba(240,68,112,.25) !important; }
        .profile-card h2,.profile-card h3 { font-family:'Manrope',sans-serif !important; letter-spacing:-.35px; }
        .app-shell input,.app-shell select,.app-shell textarea {
          background:rgba(8,6,10,.72) !important; color:#fff !important; border:1px solid rgba(255,255,255,.14) !important;
          border-radius:12px !important; padding:12px 14px !important; outline:none; transition:border-color .2s,box-shadow .2s,background .2s;
        }
        .app-shell input:focus,.app-shell select:focus,.app-shell textarea:focus {
          border-color:#e94c78 !important; box-shadow:0 0 0 3px rgba(233,76,120,.14) !important;
        }
        .app-shell button { font-family:'DM Sans',sans-serif !important; transition:transform .22s ease,box-shadow .22s ease,background .22s ease,border-color .22s ease; }
        .app-shell button:not(:disabled):hover { transform:translateY(-2px); }
        .app-shell button:disabled { opacity:.58; cursor:not-allowed; }
        .primary-button {
          border:0 !important; border-radius:999px !important; padding:12px 20px !important;
          color:white !important; font-weight:800 !important; letter-spacing:.1px;
          background:linear-gradient(110deg,#f04470,#a91e50) !important;
          box-shadow:0 8px 24px rgba(207,39,91,.24) !important;
        }
        .primary-button:hover:not(:disabled) { box-shadow:0 12px 30px rgba(240,68,112,.38) !important; }
        .logout-button {
          border:1px solid rgba(255,255,255,.15) !important; border-radius:999px !important; padding:11px 17px !important;
          color:#f4eaf0 !important; background:rgba(255,255,255,.055) !important;
        }
        .auth-card {
          width:min(100%,510px) !important; margin:7vh auto 40px !important; padding:clamp(24px,5vw,42px) !important;
          border:1px solid rgba(255,255,255,.11) !important; border-radius:28px !important;
          background:linear-gradient(145deg,rgba(49,20,37,.96),rgba(13,9,15,.98)) !important;
          box-shadow:0 30px 100px rgba(0,0,0,.5); animation:pendoRise .65s ease both;
        }
        .auth-card h1 { font:800 clamp(2.2rem,7vw,3.5rem)/1.05 'Manrope',sans-serif !important; letter-spacing:-2px; }
        .auth-tabs { display:flex; gap:8px; padding:5px; border-radius:999px; background:rgba(0,0,0,.28); }
        .auth-tabs button { flex:1; border:0; border-radius:999px; padding:11px; color:#d7c4ce; background:transparent; }
        .auth-tabs button.active { color:#fff; background:linear-gradient(110deg,#e94370,#9d204d); box-shadow:0 5px 18px rgba(220,45,100,.25); }
        .profile-card section[aria-label="Member discovery"] > div[style*="grid-template-columns: repeat(auto-fit, minmax(220px"] { grid-template-columns:repeat(auto-fill,minmax(min(100%,245px),1fr)) !important; }
        .profile-card section[aria-label="Member discovery"] article {
          position:relative; overflow:hidden; padding:10px !important; border-radius:20px !important;
          background:linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.025)) !important;
          border:1px solid rgba(255,255,255,.1) !important; box-shadow:0 12px 28px rgba(0,0,0,.22);
          animation:pendoCardIn .55s both; transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s,border-color .35s !important;
        }
        .profile-card section[aria-label="Member discovery"] article:hover { transform:translateY(-7px) !important; border-color:rgba(240,68,112,.48) !important; box-shadow:0 22px 44px rgba(0,0,0,.38); }
        .profile-card section[aria-label="Member discovery"] article img {
          height:290px !important; border-radius:14px !important; object-fit:cover; transition:transform .65s cubic-bezier(.2,.8,.2,1),filter .4s;
        }
        .profile-card section[aria-label="Member discovery"] article:hover img { transform:scale(1.045); filter:saturate(1.08); }
        .profile-card section[aria-label="Member discovery"] article h3 { font-size:1.13rem !important; margin-top:12px !important; }
        .profile-card section[aria-label="Member discovery"] article button { min-height:43px; }
        .profile-card section[aria-label="Messaging"] { scroll-margin-top:90px; }
        .member-nav-actions { display:flex; align-items:center; gap:9px; }
        .member-nav-icon { position:relative; display:grid; place-items:center; width:42px; height:42px; border:1px solid rgba(255,255,255,.13) !important; border-radius:14px; color:#fff !important; background:rgba(255,255,255,.065) !important; font-size:1.3rem; cursor:pointer; transition:transform .2s ease,background .2s ease,border-color .2s ease; }
        .member-nav-icon:hover { transform:translateY(-2px); background:rgba(240,68,112,.18) !important; border-color:rgba(240,68,112,.5) !important; }
        .member-nav-icon i { position:absolute; top:-5px; right:-5px; min-width:18px; height:18px; padding:0 4px; display:grid; place-items:center; border-radius:20px; background:#f04470; color:#fff; font-size:.65rem; font-style:normal; font-weight:800; border:2px solid #180e16; }
        .inbox-backdrop { position:fixed; inset:0; z-index:1100; display:flex; align-items:flex-start; justify-content:center; padding:clamp(76px,9vh,108px) 18px 18px; background:rgba(5,3,7,.78); backdrop-filter:blur(12px); animation:pendoFade .2s ease both; }
        .inbox-dialog { width:min(100%,1080px); max-height:calc(100dvh - clamp(94px,11vh,126px)); overflow:auto; padding:clamp(14px,2.5vw,24px); border:1px solid rgba(255,255,255,.14); border-radius:24px; background:linear-gradient(145deg,#281522,#100b12 78%); box-shadow:0 30px 100px rgba(0,0,0,.65); animation:pendoDropIn .32s cubic-bezier(.2,.8,.2,1) both; }
        .inbox-dialog-header { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; }
        .inbox-dialog-header h2 { margin:3px 0; }
        #pendo-notifications { scroll-margin-top:90px; }
        @media(max-width:700px) { .member-nav-actions { gap:6px; } .member-nav-icon { width:38px; height:38px; border-radius:12px; } .inbox-backdrop { align-items:flex-start; padding:76px 10px max(12px,env(safe-area-inset-bottom)); } .inbox-dialog { width:100%; max-height:calc(100dvh - 90px - env(safe-area-inset-bottom)); border-radius:20px; padding:16px 12px; } }
        .profile-summary-card { display:flex; align-items:center; gap:22px; margin:24px 0 !important; padding:22px !important; border:1px solid rgba(255,255,255,.10); border-radius:22px; background:linear-gradient(135deg,rgba(255,255,255,.06),rgba(255,255,255,.02)); box-shadow:0 16px 44px rgba(0,0,0,.18); animation:pendoRise .5s ease both; }
        .profile-summary-photo-wrap { position:relative; flex:0 0 auto; width:116px; height:116px; }
        .profile-summary-photo { width:116px; height:116px; display:block; object-fit:cover; border-radius:50%; border:3px solid #d7ad78; box-shadow:0 8px 26px rgba(0,0,0,.3); }
        .profile-summary-placeholder { display:grid; place-items:center; background:rgba(201,164,106,.12); color:#e7bd85; font-size:3rem; }
        .profile-photo-edit-button { position:absolute; right:-3px; bottom:1px; width:39px; height:39px; border:2px solid #1a1018 !important; border-radius:50%; color:#fff !important; background:linear-gradient(135deg,#f04470,#a91e50) !important; box-shadow:0 6px 18px rgba(240,68,112,.4); font-size:1.25rem; cursor:pointer; }
        .profile-summary-copy { min-width:0; flex:1; }.profile-summary-copy h2 { margin:6px 0 !important; font-size:1.3rem; }
        .profile-summary-copy p { margin:4px 0 8px; color:#c4b2bd; line-height:1.5; }.profile-summary-meta { color:#e7bd85; font-size:.85rem; margin-bottom:10px; }
        .profile-summary-edit-link { padding:0; border:0; background:transparent; color:#f28ba6; font-weight:800; cursor:pointer; }
        .profile-editor-backdrop { position:fixed; inset:0; z-index:1000; display:flex; align-items:flex-start; justify-content:center; padding:clamp(76px,9vh,108px) 18px 18px; background:rgba(5,3,7,.78); backdrop-filter:blur(12px); animation:pendoFade .2s ease both; }
        .profile-editor-modal { width:min(100%,720px); max-height:calc(100dvh - clamp(94px,11vh,126px)); overflow:auto; padding:clamp(18px,3vw,30px); border:1px solid rgba(255,255,255,.14); border-radius:24px; background:linear-gradient(145deg,#281522,#100b12 78%); box-shadow:0 30px 100px rgba(0,0,0,.65); animation:pendoDropIn .32s cubic-bezier(.2,.8,.2,1) both; }
        .profile-editor-header { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; margin-bottom:20px; }.profile-editor-header h2 { margin:5px 0 !important; font-size:1.55rem; }.profile-editor-header p { margin:0; color:#c4b2bd; font-size:.9rem; }
        .profile-editor-close { width:38px; height:38px; flex:0 0 auto; border:1px solid rgba(255,255,255,.14) !important; border-radius:50%; color:#fff !important; background:rgba(255,255,255,.07) !important; font-size:1.5rem; }
        .profile-photo-editor-panel { display:flex; align-items:center; gap:18px; padding:16px; margin-bottom:20px; border:1px solid rgba(255,255,255,.09); border-radius:17px; background:rgba(255,255,255,.035); }
        .profile-photo-editor-preview { width:92px; height:92px; object-fit:cover; border-radius:50%; border:2px solid #d7ad78; }.profile-photo-editor-controls { min-width:0; flex:1; display:flex; flex-direction:column; align-items:flex-start; gap:9px; }
        .profile-photo-editor-controls p { margin:0; color:#bcaab4; font-size:.84rem; line-height:1.45; }.profile-photo-editor-controls input[type=file] { width:100%; font-size:.82rem; }
        .profile-editor-fields { display:grid; grid-template-columns:1fr 1fr; gap:10px 14px; }.profile-editor-fields label { align-self:end; color:#c7aab5; font-size:.82rem; font-weight:700; }
        .profile-editor-fields input,.profile-editor-fields select,.profile-editor-fields textarea { width:100%; min-width:0; }.profile-editor-fields textarea { grid-column:1 / -1; }
        .profile-editor-actions { display:flex; justify-content:flex-end; gap:10px; margin-top:20px; padding-top:16px; border-top:1px solid rgba(255,255,255,.09); }
        @keyframes pendoFade { from { opacity:0; } to { opacity:1; } } @keyframes pendoModalIn { from { opacity:0; transform:translateY(18px) scale(.985); } to { opacity:1; transform:translateY(0) scale(1); } } @keyframes pendoDropIn { from { opacity:0; transform:translateY(-16px); } to { opacity:1; transform:translateY(0); } }
        footer { max-width:1440px; margin:28px auto 0 !important; color:#806b78 !important; font-size:.78rem; text-align:center; }
        @keyframes pendoRise { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
        @keyframes pendoCardIn { from { opacity:0; transform:translateY(14px) scale(.985); } to { opacity:1; transform:translateY(0) scale(1); } }
        @media (max-width:700px) {
          .profile-summary-card { align-items:flex-start; gap:14px; padding:16px !important; }
          .profile-summary-photo-wrap,.profile-summary-photo { width:88px; height:88px; }
          .profile-photo-edit-button { width:34px; height:34px; font-size:1.05rem; }
          .profile-editor-backdrop { align-items:flex-start; padding:76px 10px max(12px,env(safe-area-inset-bottom)); }
          .profile-editor-modal { width:100%; max-height:calc(100dvh - 90px - env(safe-area-inset-bottom)); border-radius:20px; padding:20px 16px; }
          .profile-photo-editor-panel { align-items:flex-start; }.profile-photo-editor-preview { width:76px; height:76px; }
          .profile-editor-fields { grid-template-columns:1fr; gap:8px; }.profile-editor-fields textarea { grid-column:auto; }
          .profile-editor-actions { position:sticky; bottom:-1px; background:linear-gradient(180deg,rgba(16,11,18,.88),#100b12 28%); padding:14px 0 2px; }
          .app-shell { padding:0 12px 24px !important; }
          .navbar { margin-bottom:14px !important; padding:14px 4px !important; }
          .nav-tagline { max-width:125px; text-align:right; font-size:.7rem; }
          .profile-card { padding:15px !important; border-radius:21px !important; }
          .profile-card section[aria-label] { padding:15px !important; border-radius:18px !important; }
          .profile-card section[aria-label="Member discovery"] article img { height:245px !important; }
          .profile-card section[aria-label="Member discovery"] > div[style*="grid-template-columns: repeat(auto-fit, minmax(220px"] { grid-template-columns:repeat(2,minmax(0,1fr)) !important; gap:9px !important; }
          .profile-card section[aria-label="Member discovery"] article { padding:8px !important; }
          .profile-card section[aria-label="Member discovery"] article img { height:190px !important; }
        }
        @media (max-width:390px) {
          .profile-card section[aria-label="Member discovery"] > div[style*="grid-template-columns: repeat(auto-fit, minmax(220px"] { grid-template-columns:1fr !important; }
          .profile-card section[aria-label="Member discovery"] article img { height:260px !important; }
        }
        @media (prefers-reduced-motion:reduce) {
          *,*::before,*::after { scroll-behavior:auto !important; animation-duration:.01ms !important; animation-iteration-count:1 !important; transition-duration:.01ms !important; }
        }
      `}</style>
      <nav className="navbar">
        <a className="brand" href="/">Pendo<span>Dating</span></a>
        {session ? (
          <div className="member-nav-actions" aria-label="Member shortcuts">
            <button type="button" className="member-nav-icon" aria-label="Open notifications"
              title="Notifications" onClick={() => {
                setNotificationsOpen(true);
                window.setTimeout(() => document.getElementById("pendo-notifications")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
              }}>
              <span aria-hidden="true">🔔</span>
              {notifications.some(item => !item.is_read) && <i>{notifications.filter(item => !item.is_read).length}</i>}
            </button>
            <button type="button" className="member-nav-icon" aria-label="Open inbox" title="Messages / Inbox"
              onClick={() => { setInboxOpen(true); loadConversations(); }}>
              <span aria-hidden="true">✉</span>
              {conversations.some(item => item.unreadCount > 0) && <i>{conversations.reduce((sum, item) => sum + (item.unreadCount || 0), 0)}</i>}
            </button>
            <button type="button" className="member-nav-icon profile-shortcut" aria-label="Go to your profile"
              title="Your profile" onClick={() => document.getElementById("pendo-profile-summary")?.scrollIntoView({ behavior: "smooth", block: "start" })}>👤</button>
          </div>
        ) : <span className="nav-tagline">Meaningful connections. Worldwide.</span>}
      </nav>

      {session && runtimeSettings?.maintenance_mode === true && adminCheck !== "admin" && adminCheck !== "checking" ? (
        <section className="auth-card">
          <div className="eyebrow">TEMPORARILY UNAVAILABLE</div>
          <h1>We’ll be back soon.</h1>
          <p className="subtitle">Pendo Dating is temporarily undergoing scheduled maintenance. Please check back shortly.</p>
          {runtimeSettingsError && <p className="error-message">{runtimeSettingsError}</p>}
        </section>
      ) : !session ? (
        <section className="auth-card">
          <div className="eyebrow">A WORLD OF CONNECTIONS</div>
          <h1>{mode === "signup" ? "Find your person." : "Welcome back."}</h1>
          <p className="subtitle">
            {mode === "signup"
              ? "Discover meaningful relationships beyond borders."
              : "Your next meaningful connection could be waiting."}
          </p>

          <div className="auth-tabs">
            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              disabled={runtimeSettingsLoading || runtimeSettings?.registrations_enabled === false || runtimeSettings?.maintenance_mode === true}
              onClick={() => { setMode("signup"); setError(""); setMessage(""); }}
            >
              Create account
            </button>
            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => { setMode("login"); setError(""); setMessage(""); }}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            {mode === "signup" && (
              <>
                <label>Full name</label>
                <input name="name" value={form.name} onChange={updateField} placeholder="Your name" required />

                <label>Date of birth</label>
                <input name="birthDate" type="date" value={form.birthDate} onChange={updateField} required />
                <small>You must be at least 18 years old to join.</small>
              </>
            )}

            <label>Email address</label>
            <input name="email" type="email" value={form.email} onChange={updateField} placeholder="you@example.com" required />

            <label>Password</label>
            <input name="password" type="password" value={form.password} onChange={updateField} placeholder="At least 8 characters" minLength="8" required />

            <button className="primary-button" type="submit" disabled={loading}>
              {loading ? "Please wait..." : mode === "signup" ? "Create my account" : "Sign in"}
            </button>
          </form>

          {error && <p className="error-message">{error}</p>}
          {message && <p className="success-message">{message}</p>}

          <p className="legal-note">
            By continuing, you agree to use Pendo Dating respectfully and responsibly.
            Adults aged 18+ only.
          </p>
        </section>
      ) : (
        <section className="profile-card">
          <div className="eyebrow">YOUR PENDO PROFILE</div>
          <h1>Hello, {profile?.display_name || session.user.email}</h1>
          <p className="subtitle">Let's help people discover the real you.</p>

          <section id="pendo-profile-summary" aria-label="Your profile summary" className="profile-summary-card">
            <div className="profile-summary-photo-wrap">
              {currentPhoto ? (
                <img src={currentPhoto} alt="Your profile" className="profile-summary-photo" />
              ) : (
                <div className="profile-summary-photo profile-summary-placeholder" aria-label="No profile photo">♡</div>
              )}
              <button type="button" className="profile-photo-edit-button"
                onClick={openProfileEditor}
                aria-label="Edit profile and profile photo" title="Edit profile">✎</button>
            </div>
            <div className="profile-summary-copy">
              <div className="eyebrow">YOUR PROFILE</div>
              <h2>{profile?.display_name || "Complete your profile"}</h2>
              <p>{profile?.bio || "Add a little about yourself so people can get to know you."}</p>
              <div className="profile-summary-meta">{[profile?.city, profile?.country].filter(Boolean).join(", ") || "Add your location"}</div>
              <button type="button" className="profile-summary-edit-link"
                onClick={openProfileEditor}>
                <span aria-hidden="true">✎</span> Edit profile
              </button>
            </div>
          </section>

          {editProfileOpen && (
            <div className="profile-editor-backdrop" role="presentation"
              onMouseDown={event => { if (event.target === event.currentTarget && !loading && !photoLoading) setEditProfileOpen(false); }}>
              <section className="profile-editor-modal" role="dialog" aria-modal="true" aria-labelledby="profile-editor-title">
                <div className="profile-editor-header">
                  <div><div className="eyebrow">MAKE IT YOURS</div><h2 id="profile-editor-title">Edit your profile</h2>
                    <p>Update your photo and the details people see.</p></div>
                  <button type="button" className="profile-editor-close" onClick={() => setEditProfileOpen(false)}
                    disabled={loading || photoLoading} aria-label="Close profile editor">×</button>
                </div>
                <section aria-label="Profile photo editor" className="profile-photo-editor-panel">
                  {currentPhoto ? <img src={currentPhoto} alt="Your profile" className="profile-photo-editor-preview" />
                    : <div className="profile-photo-editor-preview profile-summary-placeholder">♡</div>}
                  <div className="profile-photo-editor-controls">
                    <strong>Your profile photo</strong><p>JPG, PNG or WEBP, maximum 5 MB.</p>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelection}
                      disabled={photoLoading} aria-label="Choose a profile photo" />
                    {photoFile && <button className="primary-button" type="button" onClick={uploadProfilePhoto} disabled={photoLoading}>
                      {photoLoading ? "Uploading..." : "Upload photo"}</button>}
                    {profile?.avatar_path && !photoFile && <button className="logout-button" type="button"
                      onClick={removeProfilePhoto} disabled={photoLoading}>{photoLoading ? "Please wait..." : "Remove photo"}</button>}
                  </div>
                </section>
                <form className="profile-editor-form" onSubmit={saveProfile}>
                  <div className="profile-editor-fields">
                    <label>Display name</label>
                    <input name="name" value={form.name || profile?.display_name || ""} onChange={updateField} required />
                    <label>Gender</label>
                    <select name="gender" value={form.gender || profile?.gender || ""} onChange={updateField}>
                      <option value="">Select gender</option><option value="Woman">Woman</option><option value="Man">Man</option>
                      <option value="Non-binary">Non-binary</option><option value="Prefer not to say">Prefer not to say</option>
                    </select>
                    <label>Country</label><input name="country" value={form.country || profile?.country || ""} onChange={updateField} placeholder="Your country" />
                    <label>City</label><input name="city" value={form.city || profile?.city || ""} onChange={updateField} placeholder="Your city" />
                    <label>About me</label><textarea name="bio" value={form.bio || profile?.bio || ""} onChange={updateField}
                      placeholder="Tell people a little about yourself..." rows="4" />
                    <label>Interests</label><input name="interests" value={form.interests || (profile?.interests || []).join(", ")}
                      onChange={updateField} placeholder="Travel, music, business, nature..." />
                  </div>
                  <div className="profile-editor-actions">
                    <button className="logout-button" type="button" onClick={() => setEditProfileOpen(false)} disabled={loading || photoLoading}>Cancel</button>
                    <button className="primary-button" type="submit" disabled={loading || photoLoading}>{loading ? "Saving..." : "Save changes"}</button>
                  </div>
                </form>
                {error && <p className="error-message">{error}</p>}
                {message && <p className="success-message">{message}</p>}
              </section>
            </div>
          )}


          {adminCheck === "admin" && adminStats && (
            <section
              aria-label="Administrator dashboard"
              style={{
                margin: "20px 0",
                padding: "18px",
                border: "1px solid rgba(190, 150, 105, 0.45)",
                borderRadius: "16px",
                background: "rgba(190, 150, 105, 0.08)"
              }}
            >
              <div className="eyebrow">PENDO ADMINISTRATION</div>
              <h2 style={{ marginTop: "8px" }}>
                Admin dashboard access confirmed
              </h2>
              <p className="subtitle">
                Your administrator session is verified. Platform overview:
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))",
                  gap: "10px"
                }}
              >
                {[
                  ["Total members", adminStats.total_members],
                  ["Active members", adminStats.active_members],
                  ["New today", adminStats.new_members_today],
                  ["Matches", adminStats.total_matches],
                  ["Conversations", adminStats.total_conversations],
                  ["Messages", adminStats.total_messages],
                  ["Pending reports", adminStats.pending_reports]
                ].map(([label, value]) => (
                  <div
                    key={label}
                    style={{
                      padding: "12px",
                      borderRadius: "12px",
                      background: "rgba(255,255,255,0.06)"
                    }}
                  >
                    <div style={{ fontSize: "12px", opacity: 0.75 }}>
                      {label}
                    </div>
                    <strong
                      style={{
                        display: "block",
                        fontSize: "23px",
                        marginTop: "5px"
                      }}
                    >
                      {Number(value ?? 0).toLocaleString()}
                    </strong>
                  </div>
                ))}
              </div>
            </section>
          )}

          {adminCheck === "admin" && (
            <section
              aria-label="Member management"
              style={{
                margin: "20px 0",
                padding: "18px",
                border: "1px solid rgba(190, 150, 105, 0.35)",
                borderRadius: "16px",
                background: "rgba(255,255,255,0.035)"
              }}
            >
              <div className="eyebrow">PENDO ADMINISTRATION</div>
              <h2 style={{ margin: "8px 0" }}>Member management</h2>
              <p className="subtitle">Search member profiles, review account status, and activate or deactivate profiles.</p>

              <form
                onSubmit={event => {
                  event.preventDefault();
                  setAdminMembersOffset(0);
                  loadAdminMembers({ offset: 0, append: false });
                }}
                style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: "9px", margin: "14px 0" }}
              >
                <input
                  value={adminMemberSearch}
                  onChange={event => setAdminMemberSearch(event.target.value)}
                  placeholder="Search name, country or city"
                  aria-label="Search members"
                />
                <button type="submit" className="primary-button" disabled={adminMembersLoading}>Search</button>
              </form>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
                {[
                  ["all", "All members"],
                  ["active", "Active"],
                  ["inactive", "Inactive"]
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={adminMemberStatus === value ? "primary-button" : "logout-button"}
                    onClick={() => setAdminMemberStatus(value)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="logout-button"
                  onClick={() => loadAdminMembers({ offset: 0, append: false })}
                  disabled={adminMembersLoading}
                >
                  Refresh
                </button>
              </div>

              {adminMembersError && <p className="error-message" role="alert">{adminMembersError}</p>}
              {adminMembersLoading && <p className="subtitle">Loading members...</p>}
              {!adminMembersLoading && adminMembers.length === 0 && !adminMembersError && (
                <p className="subtitle">No members found for this search.</p>
              )}

              <div style={{ display: "grid", gap: "10px" }}>
                {adminMembers.map(member => (
                  <article
                    key={member.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px",
                      padding: "13px",
                      borderRadius: "12px",
                      border: "1px solid rgba(190, 150, 105, 0.22)",
                      background: "rgba(255,255,255,0.035)"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "11px", minWidth: 0 }}>
                      {member.avatar_path ? (
                        <img
                          src={supabase.storage.from(PHOTO_BUCKET).getPublicUrl(member.avatar_path).data.publicUrl}
                          alt=""
                          style={{ width: "46px", height: "46px", borderRadius: "50%", objectFit: "cover" }}
                        />
                      ) : (
                        <div aria-hidden="true" style={{ width: "46px", height: "46px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(190,150,105,0.16)" }}>
                          {(member.display_name || "M").slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: "block", overflowWrap: "anywhere" }}>{member.display_name || "Unnamed member"}</strong>
                        <small style={{ opacity: 0.75 }}>
                          {[member.city, member.country].filter(Boolean).join(", ") || "Location not provided"}
                          {member.gender ? ` · ${member.gender}` : ""}
                        </small>
                        <div>
                          <small style={{ color: member.is_active ? "#70c99a" : "#e5a0a0" }}>
                            {member.is_active ? "Active profile" : "Inactive profile"}
                          </small>
                          {member.created_at && <small style={{ opacity: 0.65 }}> · Joined {new Date(member.created_at).toLocaleDateString()}</small>}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="logout-button"
                      disabled={adminMemberActionId === member.id}
                      onClick={() => updateAdminMemberStatus(member)}
                    >
                      {adminMemberActionId === member.id
                        ? "Updating..."
                        : member.is_active ? "Deactivate profile" : "Activate profile"}
                    </button>
                  </article>
                ))}
              </div>

              {adminMembersHasMore && (
                <button
                  type="button"
                  className="logout-button"
                  style={{ marginTop: "14px" }}
                  disabled={adminMembersLoading}
                  onClick={() => loadAdminMembers({ offset: adminMembersOffset, append: true })}
                >
                  Load more members
                </button>
              )}
              <p className="subtitle" style={{ marginTop: "12px", fontSize: "0.78rem" }}>
                Profile deactivation hides a member from active discovery. It does not disable their sign-in account.
              </p>
            </section>
          )}

          {adminCheck === "admin" && (
            <section
              aria-label="Reports and moderation"
              style={{
                margin: "20px 0",
                padding: "18px",
                border: "1px solid rgba(190, 150, 105, 0.4)",
                borderRadius: "16px",
                background: "rgba(159, 53, 79, 0.07)"
              }}
            >
              <div className="eyebrow">PENDO TRUST & SAFETY</div>
              <h2 style={{ margin: "8px 0" }}>Reports & moderation</h2>
              <p className="subtitle">
                Review member reports, document decisions and track moderation outcomes.
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", margin: "14px 0" }}>
                {[
                  ["all", "All reports"],
                  ["pending", "Pending"],
                  ["under_review", "Under review"],
                  ["resolved", "Resolved"],
                  ["dismissed", "Dismissed"]
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={adminReportStatus === value ? "primary-button" : "logout-button"}
                    onClick={() => setAdminReportStatus(value)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="logout-button"
                  onClick={() => loadAdminReports({ offset: 0, append: false })}
                  disabled={adminReportsLoading}
                >
                  Refresh
                </button>
              </div>

              {adminReportsError && (
                <p className="error-message" role="alert">{adminReportsError}</p>
              )}
              {adminReportsLoading && (
                <p className="subtitle">Loading reports...</p>
              )}
              {!adminReportsLoading && adminReports.length === 0 && !adminReportsError && (
                <p className="subtitle">No reports found in this category.</p>
              )}

              <div style={{ display: "grid", gap: "14px" }}>
                {adminReports.map(report => {
                  const draft = adminReportDrafts[report.id] || {
                    status: report.status || "pending",
                    notes: report.review_notes || ""
                  };

                  return (
                    <article
                      key={report.id}
                      style={{
                        padding: "14px",
                        borderRadius: "12px",
                        border: "1px solid rgba(190, 150, 105, 0.25)",
                        background: "rgba(255,255,255,0.04)"
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                        <strong>Report: {report.reason || "Unspecified reason"}</strong>
                        <small style={{
                          color: report.status === "pending" ? "#e5b86b" :
                            report.status === "resolved" ? "#70c99a" :
                            report.status === "dismissed" ? "#e5a0a0" : "#b8c7e0"
                        }}>
                          {(report.status || "pending").replace("_", " ").toUpperCase()}
                        </small>
                      </div>

                      <div style={{ display: "grid", gap: "5px", marginTop: "10px", fontSize: "0.9rem" }}>
                        <div><strong>Reporter:</strong> {report.reporter_name || "Unknown member"}</div>
                        <div><strong>Reported member:</strong> {report.reported_user_name || "Unknown member"}</div>
                        <div><strong>Submitted:</strong> {report.created_at ? new Date(report.created_at).toLocaleString() : "Date unavailable"}</div>
                      </div>

                      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "12px 0" }}>
                        {report.details || "No additional details provided."}
                      </p>

                      {report.reviewed_at && (
                        <small className="subtitle">
                          Last reviewed: {new Date(report.reviewed_at).toLocaleString()}
                        </small>
                      )}

                      <label style={{ display: "block", marginTop: "12px" }}>
                        Moderation status
                      </label>
                      <select
                        value={draft.status}
                        onChange={event => setAdminReportDrafts(current => ({
                          ...current,
                          [report.id]: { ...draft, status: event.target.value }
                        }))}
                        style={{ width: "100%", marginTop: "6px" }}
                      >
                        <option value="pending">Pending</option>
                        <option value="under_review">Under review</option>
                        <option value="resolved">Resolved</option>
                        <option value="dismissed">Dismissed</option>
                      </select>

                      <label style={{ display: "block", marginTop: "12px" }}>
                        Moderator notes
                      </label>
                      <textarea
                        value={draft.notes}
                        maxLength={5000}
                        rows={3}
                        placeholder="Record the review findings and action taken..."
                        onChange={event => setAdminReportDrafts(current => ({
                          ...current,
                          [report.id]: { ...draft, notes: event.target.value }
                        }))}
                        style={{ width: "100%", marginTop: "6px", resize: "vertical" }}
                      />

                      <button
                        type="button"
                        className="primary-button"
                        style={{ marginTop: "10px" }}
                        disabled={adminReportActionId === report.id}
                        onClick={() => saveAdminReportReview(report)}
                      >
                        {adminReportActionId === report.id ? "Saving review..." : "Save moderation review"}
                      </button>
                    </article>
                  );
                })}
              </div>

              {adminReportsHasMore && (
                <button
                  type="button"
                  className="logout-button"
                  style={{ marginTop: "14px" }}
                  disabled={adminReportsLoading}
                  onClick={() => loadAdminReports({ offset: adminReportsOffset, append: true })}
                >
                  Load more reports
                </button>
              )}

              <p className="subtitle" style={{ marginTop: "12px", fontSize: "0.78rem" }}>
                Moderation decisions record the reviewing administrator or moderator and the review timestamp.
              </p>
            </section>
          )}

          {adminCheck === "admin" && (
            <section
              aria-label="Platform settings"
              style={{
                margin: "20px 0",
                padding: "18px",
                border: "1px solid rgba(190, 150, 105, 0.4)",
                borderRadius: "16px",
                background: "rgba(255,255,255,0.04)"
              }}
            >
              <div className="eyebrow">PENDO ADMINISTRATION</div>
              <h2 style={{ margin: "8px 0" }}>Platform settings</h2>
              <p className="subtitle">
                Manage platform-wide controls. Changes are saved securely and record the administrator and update time.
              </p>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", margin: "14px 0" }}>
                <button
                  type="button"
                  className="logout-button"
                  onClick={loadAdminSettings}
                  disabled={adminSettingsLoading}
                >
                  {adminSettingsLoading ? "Refreshing..." : "Refresh settings"}
                </button>
              </div>

              {adminSettingsError && (
                <p className="error-message" role="alert">{adminSettingsError}</p>
              )}
              {adminSettingsMessage && (
                <p role="status" style={{ color: "#70c99a" }}>{adminSettingsMessage}</p>
              )}
              {adminSettingsLoading && !adminSettingsLoaded && (
                <p className="subtitle">Loading platform settings...</p>
              )}

              {adminSettingsLoaded && (
                <div style={{ display: "grid", gap: "14px" }}>
                  <article style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(190,150,105,0.25)" }}>
                    <strong>Platform identity</strong>
                    <label htmlFor="pendo-setting-platform-name" style={{ display: "block", marginTop: "12px" }}>
                      Platform name
                    </label>
                    <input
                      id="pendo-setting-platform-name"
                      type="text"
                      maxLength={80}
                      value={adminSettings.platform_name ?? ""}
                      onChange={event => setAdminSettings(current => ({ ...current, platform_name: event.target.value }))}
                      style={{ width: "100%", marginTop: "6px" }}
                    />
                    <button
                      type="button"
                      className="primary-button"
                      style={{ marginTop: "10px" }}
                      disabled={adminSettingSaving === "platform_name"}
                      onClick={() => saveAdminSetting("platform_name")}
                    >
                      {adminSettingSaving === "platform_name" ? "Saving..." : "Save platform name"}
                    </button>

                    <label htmlFor="pendo-setting-support-email" style={{ display: "block", marginTop: "16px" }}>
                      Support email
                    </label>
                    <input
                      id="pendo-setting-support-email"
                      type="email"
                      maxLength={254}
                      value={adminSettings.support_email ?? ""}
                      onChange={event => setAdminSettings(current => ({ ...current, support_email: event.target.value }))}
                      placeholder="support@example.com"
                      style={{ width: "100%", marginTop: "6px" }}
                    />
                    <button
                      type="button"
                      className="primary-button"
                      style={{ marginTop: "10px" }}
                      disabled={adminSettingSaving === "support_email"}
                      onClick={() => saveAdminSetting("support_email")}
                    >
                      {adminSettingSaving === "support_email" ? "Saving..." : "Save support email"}
                    </button>
                  </article>

                  <article style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(190,150,105,0.25)" }}>
                    <strong>Platform access and features</strong>
                    {[
                      ["maintenance_mode", "Maintenance mode", "Blocks normal member access during maintenance while administrators retain dashboard access."],
                      ["registrations_enabled", "New member registrations", "Allow or disallow new account registration."],
                      ["messaging_enabled", "Member messaging", "Allow or disallow messaging."],
                      ["likes_enabled", "Member likes", "Allow or disallow sending likes."],
                      ["discovery_enabled", "Member discovery", "Allow or disallow profile discovery."]
                    ].map(([key, label, description]) => (
                      <div key={key} style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        flexWrap: "wrap",
                        padding: "12px 0",
                        borderBottom: "1px solid rgba(190,150,105,0.15)"
                      }}>
                        <div style={{ flex: "1 1 220px" }}>
                          <div><strong>{label}</strong></div>
                          <small className="subtitle">{description}</small>
                        </div>
                        <button
                          type="button"
                          className={adminSettings[key] ? "primary-button" : "logout-button"}
                          disabled={adminSettingSaving === key}
                          onClick={() => setAdminSettings(current => ({ ...current, [key]: !current[key] }))}
                          aria-pressed={Boolean(adminSettings[key])}
                        >
                          {adminSettings[key] ? "Enabled" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          className="logout-button"
                          disabled={adminSettingSaving === key}
                          onClick={() => saveAdminSetting(key)}
                        >
                          {adminSettingSaving === key ? "Saving..." : "Save"}
                        </button>
                      </div>
                    ))}
                  </article>

                  <article style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(190,150,105,0.25)" }}>
                    <strong>Membership requirements</strong>
                    <label htmlFor="pendo-setting-minimum-age" style={{ display: "block", marginTop: "12px" }}>
                      Minimum membership age
                    </label>
                    <input
                      id="pendo-setting-minimum-age"
                      type="number"
                      min={18}
                      max={100}
                      step={1}
                      value={adminSettings.minimum_age ?? 18}
                      onChange={event => setAdminSettings(current => ({ ...current, minimum_age: event.target.value }))}
                      style={{ width: "100%", marginTop: "6px" }}
                    />
                    <button
                      type="button"
                      className="primary-button"
                      style={{ marginTop: "10px" }}
                      disabled={adminSettingSaving === "minimum_age"}
                      onClick={() => saveAdminSetting("minimum_age")}
                    >
                      {adminSettingSaving === "minimum_age" ? "Saving..." : "Save minimum age"}
                    </button>
                  </article>
                </div>
              )}

              <p className="subtitle" style={{ marginTop: "14px", fontSize: "0.78rem" }}>
                Note: saving a setting stores it in the database. Features such as maintenance mode, registration restrictions, and messaging/discovery controls must also be enforced in their respective application flows before they affect members.
              </p>
            </section>
          )}

          <section
            id="pendo-notifications"
            aria-label="Notifications"
            style={{
              margin: "20px 0",
              padding: "16px",
              border: "1px solid rgba(190, 150, 105, 0.3)",
              borderRadius: "16px",
              background: "rgba(255,255,255,0.04)"
            }}
          >
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "10px"
            }}>
              <button
                type="button"
                className="logout-button"
                onClick={() => setNotificationsOpen(open => !open)}
                aria-expanded={notificationsOpen}
              >
                ♡ Notifications
                {notifications.some(item => !item.is_read) && (
                  <span style={{
                    display: "inline-block",
                    marginLeft: "8px",
                    minWidth: "20px",
                    padding: "2px 6px",
                    borderRadius: "20px",
                    background: "#9f354f",
                    color: "#fff",
                    fontSize: "12px",
                    fontWeight: 700
                  }}>
                    {notifications.filter(item => !item.is_read).length}
                  </span>
                )}
              </button>

              {notificationsOpen && notifications.some(item => !item.is_read) && (
                <button
                  type="button"
                  className="logout-button"
                  onClick={markAllNotificationsRead}
                >
                  Mark all as read
                </button>
              )}
            </div>

            {notificationsOpen && (
              <div style={{ marginTop: "14px" }}>
                {notificationsLoading && (
                  <p className="subtitle">Loading notifications...</p>
                )}
                {notificationsError && (
                  <p className="error-message">{notificationsError}</p>
                )}
                {!notificationsLoading && notifications.length === 0 && !notificationsError && (
                  <p className="subtitle">You are all caught up. New likes, matches and messages will appear here.</p>
                )}
                <div style={{ display: "grid", gap: "9px" }}>
                  {notifications.map(item => (
                    <article
                      key={item.id}
                      style={{
                        padding: "12px",
                        borderRadius: "12px",
                        border: "1px solid rgba(190, 150, 105, 0.2)",
                        background: item.is_read
                          ? "rgba(255,255,255,0.025)"
                          : "rgba(159,53,79,0.14)"
                      }}
                    >
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "12px"
                      }}>
                        <div style={{ minWidth: 0 }}>
                          <strong>{item.title}</strong>
                          <p style={{ margin: "5px 0", overflowWrap: "anywhere" }}>
                            {item.actorName}{item.body ? ` · ${item.body}` : ""}
                          </p>
                          <small style={{ opacity: 0.7 }}>
                            {new Date(item.created_at).toLocaleString()}
                          </small>
                        </div>
                        {!item.is_read && (
                          <button
                            type="button"
                            className="logout-button"
                            onClick={() => markNotificationRead(item.id)}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section
            aria-label="Member discovery"
            style={{
              margin: "24px 0",
              padding: "20px",
              border: "1px solid rgba(190, 150, 105, 0.3)",
              borderRadius: "18px",
              background: "rgba(255,255,255,0.04)"
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "18px" }}>
              <button
                type="button"
                className={discoveryMode === "discover" ? "primary-button" : "logout-button"}
                onClick={() => loadDiscovery("discover")}
                disabled={discoveryLoading}
              >
                Discover
              </button>
              <button
                type="button"
                className={discoveryMode === "likes" ? "primary-button" : "logout-button"}
                onClick={() => loadDiscovery("likes")}
                disabled={discoveryLoading}
              >
                Who Likes You
              </button>
            </div>

            <h2 style={{ margin: "0 0 8px", fontFamily: "inherit", fontSize: "1.2rem" }}>
              {discoveryMode === "likes" ? "People who like you" : "Discover worldwide"}
            </h2>
            <p style={{ margin: "0 0 16px", opacity: 0.78, fontSize: "0.9rem" }}>
              {discoveryMode === "likes"
                ? "Members who have already liked your profile."
                : "Explore eligible members around the world. Use the filters to narrow your search."}
            </p>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
              gap: "10px",
              marginBottom: "14px"
            }}>
              <label style={{ display: "grid", gap: "5px" }}>
                <span>Gender</span>
                <select name="gender" value={discoveryFilters.gender} onChange={updateDiscoveryFilter}>
                  <option value="">Any gender</option>
                  <option value="Woman">Woman</option>
                  <option value="Man">Man</option>
                  <option value="Non-binary">Non-binary</option>
                </select>
              </label>

              <label style={{ display: "grid", gap: "5px" }}>
                <span>Country</span>
                <input name="country" value={discoveryFilters.country} onChange={updateDiscoveryFilter} placeholder="Any country" />
              </label>

              <label style={{ display: "grid", gap: "5px" }}>
                <span>City</span>
                <input name="city" value={discoveryFilters.city} onChange={updateDiscoveryFilter} placeholder="Any city" />
              </label>

              <label style={{ display: "grid", gap: "5px" }}>
                <span>Minimum age</span>
                <input name="minAge" type="number" min="18" max="100" value={discoveryFilters.minAge} onChange={updateDiscoveryFilter} />
              </label>

              <label style={{ display: "grid", gap: "5px" }}>
                <span>Maximum age</span>
                <input name="maxAge" type="number" min="18" max="100" value={discoveryFilters.maxAge} onChange={updateDiscoveryFilter} />
              </label>

              <label style={{ display: "grid", gap: "5px" }}>
                <span>Interest</span>
                <input name="interest" value={discoveryFilters.interest} onChange={updateDiscoveryFilter} placeholder="e.g. Travel" />
              </label>
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={() => loadDiscovery(discoveryMode)}
              disabled={discoveryLoading}
            >
              {discoveryLoading ? "Searching..." : "Apply filters"}
            </button>

            {discoveryMode === "discover" && (
              <div style={{ marginTop: "24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
                  <div><div className="eyebrow">LIVE ON PENDO</div><h3 style={{ margin: "4px 0", fontSize: "1.08rem" }}>Recently Active</h3></div>
                  <span style={{ color: "#42c982", fontSize: ".76rem", fontWeight: 700 }}>● Online now</span>
                </div>
                {members.some(member => onlineMemberIds.includes(member.member_id)) ? (
                  <div style={{ display: "flex", gap: "12px", overflowX: "auto", padding: "3px 2px 12px", scrollSnapType: "x mandatory" }}>
                    {members.filter(member => onlineMemberIds.includes(member.member_id)).slice(0, 12).map(member => {
                      const photo = getProfilePhotoUrl(member.avatar_path);
                      return <article key={`active-${member.member_id}`} style={{ flex: "0 0 112px", textAlign: "center", scrollSnapAlign: "start", padding: "10px 8px", borderRadius: "15px", border: "1px solid rgba(240,68,112,.22)", background: "rgba(240,68,112,.055)" }}>
                        {photo ? <img src={photo} alt="" loading="lazy" style={{ width: "68px", height: "68px", borderRadius: "50%", objectFit: "cover", border: "2px solid #f04470" }} /> : <div style={{ width: "68px", height: "68px", borderRadius: "50%", margin: "0 auto", display: "grid", placeItems: "center", background: "rgba(240,68,112,.15)", fontSize: "1.5rem" }}>♡</div>}
                        <strong style={{ display: "block", marginTop: "7px", fontSize: ".8rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{member.display_name || "Pendo member"}</strong>
                        <small style={{ color: "#42c982", fontSize: ".68rem" }}>● Online</small>
                      </article>;
                    })}
                  </div>
                ) : <p className="subtitle" style={{ fontSize: ".84rem" }}>No one in your current results is online right now. Check back soon.</p>}
              </div>
            )}

            {discoveryMode === "discover" && members.some(member => !passedMemberIds.includes(member.member_id)) && (() => {
              const featuredMember = members.find(member => !passedMemberIds.includes(member.member_id));
              const featuredPhoto = getProfilePhotoUrl(featuredMember?.avatar_path);
              return (
                <div style={{ marginTop: "22px" }}>
                  <div className="eyebrow">YOUR NEXT CONNECTION</div>
                  <h3 style={{ margin: "4px 0 12px", fontSize: "1.08rem" }}>Featured profile</h3>
                  <article style={{ position: "relative", overflow: "hidden", borderRadius: "22px", minHeight: "390px", border: "1px solid rgba(240,68,112,.32)", background: "linear-gradient(145deg,#2b1724,#100b12)", boxShadow: "0 20px 48px rgba(0,0,0,.3)", animation: "pendoCardIn .35s ease both" }}>
                    {featuredPhoto ? <img src={featuredPhoto} alt={`${featuredMember.display_name}'s profile`} loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: "5rem", background: "radial-gradient(circle at 50% 35%,rgba(240,68,112,.25),transparent 55%)" }}>♡</div>}
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,.02) 25%,rgba(0,0,0,.88) 100%)" }} />
                    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "22px", color: "#fff" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap", marginBottom: "7px" }}>
                        {onlineMemberIds.includes(featuredMember.member_id) && <span style={{ padding: "4px 8px", borderRadius: "20px", background: "rgba(66,201,130,.2)", color: "#8cf0b5", fontSize: ".72rem", fontWeight: 800 }}>● ONLINE NOW</span>}
                        {featuredMember.has_liked_you && <span style={{ padding: "4px 8px", borderRadius: "20px", background: "rgba(240,68,112,.25)", color: "#ffd5e1", fontSize: ".72rem", fontWeight: 800 }}>LIKES YOU</span>}
                      </div>
                      <h3 style={{ margin: "0 0 5px", fontSize: "1.65rem", color: "#fff" }}>{featuredMember.display_name}{featuredMember.age ? `, ${featuredMember.age}` : ""}</h3>
                      <p style={{ margin: "0 0 8px", color: "rgba(255,255,255,.82)" }}>{[featuredMember.city, featuredMember.country].filter(Boolean).join(", ") || "Location not provided"}</p>
                      {featuredMember.bio && <p style={{ margin: "0 0 13px", color: "rgba(255,255,255,.9)", lineHeight: 1.45, maxWidth: "650px" }}>{featuredMember.bio}</p>}
                      <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
                        <button type="button" className="logout-button" onClick={() => setPassedMemberIds(previous => [...previous, featuredMember.member_id])} style={{ minWidth: "118px", borderRadius: "30px" }}>✕ Pass</button>
                        <button type="button" className="primary-button" onClick={() => toggleLike(featuredMember)} disabled={likingMemberIds.includes(featuredMember.member_id)} style={{ minWidth: "150px", borderRadius: "30px" }}>{likingMemberIds.includes(featuredMember.member_id) ? "Please wait..." : featuredMember.has_liked_them ? "♥ Liked" : "♥ Like"}</button>
                      </div>
                    </div>
                  </article>
                </div>
              );
            })()}

            {discoveryError && (
              <p className="error-message" role="alert" style={{ marginTop: "14px" }}>
                Discovery error: {discoveryError}
              </p>
            )}

            {!discoveryLoading && !discoveryError && members.length === 0 && (
              <p style={{ marginTop: "16px", opacity: 0.8 }}>
                {discoveryMode === "likes"
                  ? "No one has liked your profile yet."
                  : "No members match these filters yet. Try widening your search."}
              </p>
            )}

            {members.length > 0 && (
              <div style={{ marginTop: "22px", marginBottom: "-7px" }}>
                <div className="eyebrow">CURATED DISCOVERY</div>
                <h3 style={{ margin: "4px 0", fontSize: "1.08rem" }}>{discoveryMode === "likes" ? "People interested in you" : "Recommended for you"}</h3>
              </div>
            )}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "14px",
              marginTop: "18px"
            }}>
              {members.map(member => {
                const photoUrl = getProfilePhotoUrl(member.avatar_path);
                return (
                  <article
                    key={member.member_id}
                    style={{
                      padding: "15px",
                      borderRadius: "15px",
                      border: "1px solid rgba(190, 150, 105, 0.25)",
                      background: "rgba(0,0,0,0.12)"
                    }}
                  >
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={`${member.display_name}'s profile`}
                        loading="lazy"
                        style={{
                          width: "100%",
                          height: "190px",
                          objectFit: "cover",
                          borderRadius: "11px",
                          marginBottom: "10px"
                        }}
                      />
                    ) : (
                      <div style={{
                        height: "150px",
                        display: "grid",
                        placeItems: "center",
                        borderRadius: "11px",
                        background: "rgba(201,164,106,0.12)",
                        fontSize: "2.5rem",
                        marginBottom: "10px"
                      }}>♡</div>
                    )}

                    <h3 style={{ margin: "4px 0", fontSize: "1.08rem" }}>
                      {member.display_name}{member.age ? `, ${member.age}` : ""}
                    </h3>
                    <p style={{ margin: "4px 0 8px", opacity: 0.75, fontSize: "0.88rem" }}>
                      {[member.city, member.country].filter(Boolean).join(", ") || "Location not provided"}
                    </p>
                    {member.bio && <p style={{ margin: "8px 0", fontSize: "0.9rem" }}>{member.bio}</p>}
                    {member.interests?.length > 0 && (
                      <p style={{ margin: "8px 0", fontSize: "0.82rem", opacity: 0.8 }}>
                        Interests: {member.interests.join(", ")}
                      </p>
                    )}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "10px" }}>
                      {member.has_liked_you && (
                        <span style={{ padding: "5px 8px", borderRadius: "20px", background: "rgba(201,164,106,0.18)", fontSize: "0.76rem" }}>
                          Likes you
                        </span>
                      )}
                      {member.has_liked_them && (
                        <span style={{ padding: "5px 8px", borderRadius: "20px", background: "rgba(201,164,106,0.18)", fontSize: "0.76rem" }}>
                          You liked them
                        </span>
                      )}
                      {member.has_liked_you && member.has_liked_them && (
                        <span style={{ padding: "5px 8px", borderRadius: "20px", background: "rgba(201,164,106,0.28)", fontSize: "0.76rem" }}>
                          It's a match
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={member.has_liked_them ? "logout-button" : "primary-button"}
                      onClick={() => toggleLike(member)}
                      disabled={likingMemberIds.includes(member.member_id)}
                      aria-label={member.has_liked_them ? `Unlike ${member.display_name}` : `Like ${member.display_name}`}
                      style={{ width: "100%", marginTop: "14px" }}
                    >
                      {likingMemberIds.includes(member.member_id)
                        ? "Please wait..."
                        : member.has_liked_you && member.has_liked_them
                          ? "♥ It's a Match"
                          : member.has_liked_them
                            ? "♥ Liked · Unlike"
                            : member.has_liked_you
                              ? "♥ Like Back"
                              : "♡ Like"}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          {inboxOpen && (
            <div className="inbox-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setInboxOpen(false); }}>
              <div className="inbox-dialog" role="dialog" aria-modal="true" aria-labelledby="pendo-inbox-title">
                <div className="inbox-dialog-header">
                  <div><div className="eyebrow">YOUR CONNECTIONS</div><h2 id="pendo-inbox-title">Messages & Inbox</h2><p className="subtitle" style={{margin:0}}>Choose a conversation and chat privately.</p></div>
                  <button type="button" className="profile-editor-close" onClick={() => setInboxOpen(false)} aria-label="Close inbox">×</button>
                </div>
                <section
            aria-label="Messages and conversations"
            style={{
              margin: "24px 0",
              padding: "20px",
              border: "1px solid rgba(190, 150, 105, 0.3)",
              borderRadius: "18px",
              background: "rgba(255,255,255,0.04)"
            }}
          >
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              marginBottom: "14px"
            }}>
              <div>
                <div className="eyebrow">YOUR CONNECTIONS</div>
                <h2 style={{ margin: "4px 0", fontFamily: "inherit", fontSize: "1.35rem" }}>
                  Messages
                </h2>
                <p style={{ margin: 0, opacity: 0.75, fontSize: "0.88rem" }}>
                  Chat privately with people you've matched with.
                  <span style={{ marginLeft: "9px", color: "#42c982", whiteSpace: "nowrap" }}>
                    ● You're online
                  </span>
                </p>
              </div>
              <button
                type="button"
                className="logout-button"
                onClick={() => loadConversations()}
                disabled={conversationsLoading}
              >
                {conversationsLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>

            {messagingError && (
              <p className="error-message" role="alert">{messagingError}</p>
            )}

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
              gap: "14px",
              alignItems: "stretch"
            }}>
              <div style={{
                border: "1px solid rgba(190, 150, 105, 0.22)",
                borderRadius: "14px",
                padding: "10px",
                minWidth: 0
              }}>
                <h3 style={{ margin: "4px 4px 10px", fontSize: "0.95rem" }}>
                  Your matches
                </h3>

                {conversationsLoading && conversations.length === 0 && (
                  <p style={{ opacity: 0.7, fontSize: "0.85rem" }}>Loading conversations...</p>
                )}

                {!conversationsLoading && conversations.length === 0 && (
                  <p style={{ opacity: 0.7, fontSize: "0.85rem", lineHeight: 1.5 }}>
                    No conversations yet. When you and another member like each other, your match will appear here.
                  </p>
                )}

                <div style={{ display: "grid", gap: "7px" }}>
                  {conversations.map(conversation => {
                    const person = conversation.otherMember;
                    const photo = getProfilePhotoUrl(person?.avatar_path);
                    const active = selectedConversation?.id === conversation.id;

                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        onClick={() => openConversation(conversation)}
                        aria-pressed={active}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "9px",
                          width: "100%",
                          textAlign: "left",
                          padding: "9px",
                          borderRadius: "11px",
                          border: active
                            ? "1px solid #c9a46a"
                            : "1px solid rgba(190, 150, 105, 0.16)",
                          background: active
                            ? "rgba(201,164,106,0.16)"
                            : "rgba(0,0,0,0.10)",
                          color: "inherit",
                          cursor: "pointer"
                        }}
                      >
                        {photo ? (
                          <img
                            src={photo}
                            alt=""
                            style={{ width: "42px", height: "42px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                          />
                        ) : (
                          <span style={{
                            width: "42px", height: "42px", borderRadius: "50%",
                            display: "grid", placeItems: "center",
                            background: "rgba(201,164,106,0.16)", flexShrink: 0
                          }}>♡</span>
                        )}
                        <span style={{ minWidth: 0, flex: 1 }}>
                          <strong style={{ display: "block", fontSize: "0.87rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {person?.display_name || "Pendo member"}
                          </strong>
                          <span style={{
                            display: "block",
                            fontSize: "0.7rem",
                            color: onlineMemberIds.includes(person?.id) ? "#42c982" : "inherit",
                            opacity: onlineMemberIds.includes(person?.id) ? 1 : 0.62
                          }}>
                            {onlineMemberIds.includes(person?.id)
                              ? "● Online"
                              : formatLastSeen(person?.last_seen_at)}
                          </span>
                          <span style={{ display: "block", fontSize: "0.75rem", opacity: 0.68, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {conversation.lastMessage?.body || "Start a conversation"}
                          </span>
                        </span>
                        {conversation.unreadCount > 0 && (
                          <span style={{
                            minWidth: "21px", height: "21px", padding: "0 5px",
                            borderRadius: "20px", display: "grid", placeItems: "center",
                            background: "#c9a46a", color: "#21170f",
                            fontSize: "0.72rem", fontWeight: 700
                          }}>
                            {conversation.unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{
                border: "1px solid rgba(190, 150, 105, 0.22)",
                borderRadius: "14px",
                padding: "12px",
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                minHeight: "350px"
              }}>
                {selectedConversation ? (
                  <>
                    <div style={{
                      paddingBottom: "10px",
                      borderBottom: "1px solid rgba(190, 150, 105, 0.2)",
                      display: "flex",
                      alignItems: "center",
                      gap: "9px"
                    }}>
                      {getProfilePhotoUrl(selectedConversation.otherMember?.avatar_path) ? (
                        <img
                          src={getProfilePhotoUrl(selectedConversation.otherMember?.avatar_path)}
                          alt=""
                          style={{ width: "38px", height: "38px", borderRadius: "50%", objectFit: "cover" }}
                        />
                      ) : (
                        <span style={{ width: "38px", height: "38px", borderRadius: "50%", display: "grid", placeItems: "center", background: "rgba(201,164,106,0.16)" }}>♡</span>
                      )}
                      <div>
                        <strong>{selectedConversation.otherMember?.display_name || "Pendo member"}</strong>
                        <div style={{
                          fontSize: "0.75rem",
                          color: onlineMemberIds.includes(selectedConversation.otherMember?.id) ? "#42c982" : "inherit",
                          opacity: onlineMemberIds.includes(selectedConversation.otherMember?.id) ? 1 : 0.68
                        }}>
                          {onlineMemberIds.includes(selectedConversation.otherMember?.id)
                            ? "● Online"
                            : formatLastSeen(selectedConversation.otherMember?.last_seen_at)}
                        </div>
                      </div>
                    </div>

                    {otherMemberTyping && (
                      <div
                        role="status"
                        aria-live="polite"
                        style={{
                          padding: "7px 10px",
                          color: "#c9a46a",
                          fontSize: "0.8rem",
                          fontStyle: "italic"
                        }}
                      >
                        {selectedConversation.otherMember?.display_name || "Your match"} is typing…
                      </div>
                    )}

                    <div
                      aria-live="polite"
                      style={{
                        flex: 1,
                        minHeight: "230px",
                        maxHeight: "430px",
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: "9px",
                        padding: "12px 2px"
                      }}
                    >
                      {messagesLoading && chatMessages.length === 0 && (
                        <p style={{ textAlign: "center", opacity: 0.65 }}>Loading messages...</p>
                      )}
                      {!messagesLoading && chatMessages.length === 0 && (
                        <p style={{ textAlign: "center", opacity: 0.65, margin: "auto", fontSize: "0.88rem" }}>
                          Say hello and start your conversation.
                        </p>
                      )}
                      {chatMessages.map(chatMessage => {
                        const own = chatMessage.sender_id === session.user.id;
                        return (
                          <div
                            key={chatMessage.id}
                            style={{
                              alignSelf: own ? "flex-end" : "flex-start",
                              maxWidth: "85%",
                              padding: "9px 12px",
                              borderRadius: own ? "14px 14px 3px 14px" : "14px 14px 14px 3px",
                              background: own ? "rgba(201,164,106,0.24)" : "rgba(255,255,255,0.09)",
                              border: "1px solid rgba(190, 150, 105, 0.16)",
                              overflowWrap: "anywhere"
                            }}
                          >
                            <div style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem" }}>{chatMessage.body}</div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "5px", marginTop: "4px", fontSize: "0.68rem", opacity: 0.65 }}>
                              <time dateTime={chatMessage.created_at}>
                                {new Date(chatMessage.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </time>
                              {own && <span>{chatMessage.read_at ? "· Read" : "· Sent"}</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form onSubmit={sendChatMessage} style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
                      <textarea
                        value={messageDraft}
                        onChange={event => handleMessageDraftChange(event.target.value)}
                        onBlur={() => {
                          if (typingTimeoutRef.current) {
                            window.clearTimeout(typingTimeoutRef.current);
                            typingTimeoutRef.current = null;
                          }
                          broadcastTyping(false);
                        }}
                        placeholder="Write a message..."
                        rows="2"
                        maxLength="4000"
                        required
                        aria-label="Write a message"
                        style={{ flex: 1, minWidth: 0, resize: "vertical" }}
                      />
                      <button
                        className="primary-button"
                        type="submit"
                        disabled={sendingMessage || !messageDraft.trim()}
                      >
                        {sendingMessage ? "Sending..." : "Send"}
                      </button>
                    </form>
                  </>
                ) : (
                  <div style={{
                    flex: 1, display: "grid", placeItems: "center",
                    textAlign: "center", opacity: 0.72, padding: "20px"
                  }}>
                    <div>
                      <div style={{ fontSize: "2.2rem", marginBottom: "8px" }}>♡</div>
                      <strong>Choose a conversation</strong>
                      <p style={{ fontSize: "0.85rem", lineHeight: 1.5 }}>
                        Select one of your matches to view messages and chat in real time.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

              </div>
            </div>
          )}


          {error && <p className="error-message">{error}</p>}
          {message && <p className="success-message">{message}</p>}

          <button className="logout-button" onClick={logout}>Sign out</button>
        </section>
      )}

      <footer>© {new Date().getFullYear()} Pendo Dating. Made for meaningful connections.</footer>
    </main>
  );
}
