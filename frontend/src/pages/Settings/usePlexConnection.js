import { useCallback, useEffect, useRef, useState } from 'react';
import {
  saveSettings, discoverServers, testConnection, refreshLibrary, plexLogout, getPlexConnectionInfo,
} from '../../api';
import { usePlexLogin } from './usePlexLogin';

export const DEFAULT_PORT = '32400';

function parseUrl(url) {
  if (!url) return { hostname: '', port: DEFAULT_PORT, ssl: true };
  try {
    const u = new URL(url);
    return {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? '443' : DEFAULT_PORT),
      ssl: u.protocol === 'https:',
    };
  } catch {
    return { hostname: url, port: DEFAULT_PORT, ssl: true };
  }
}

// A discovered server connection's reachable host, mirroring how `hostname` is stored.
function connHost(conn) {
  try { return new URL(conn.uri).hostname; } catch { return conn.address; }
}

// Everything the Plex and Bibliotheken sections share: login, server address, connection test,
// library selection, save and sync. Lives above both so switching sections keeps unsaved input.
export function usePlexConnection({ section, setSection, onConnected, showToast }) {
  const [user, setUser] = useState(null);

  const [hostname, setHostname] = useState('');
  const [port, setPort] = useState(DEFAULT_PORT);
  const [ssl, setSsl] = useState(true);
  const [manualUrl, setManualUrl] = useState('');
  const [connInfo, setConnInfo] = useState(null);

  const [servers, setServers] = useState([]);
  const [selectedServer, setSelectedServer] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [discoverError, setDiscoverError] = useState('');

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testError, setTestError] = useState('');

  const [sections, setSections] = useState([]);
  const [tvSections, setTvSections] = useState([]);
  const [selectedLibraries, setSelectedLibraries] = useState([]);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [syncError, setSyncError] = useState('');

  const testedUrl = useRef(''); // server address the loaded libraries belong to

  const login = usePlexLogin({
    showToast,
    onSuccess: (u) => {
      setUser(u);
      showToast('success', '✓ Mit Plex verbunden');
      setSection('bibliotheken');
      onConnected?.();
    },
  });
  const { setClientId } = login;

  const refreshConnInfo = useCallback(async () => {
    try {
      setConnInfo(await getPlexConnectionInfo());
    } catch {
      setConnInfo(null);
    }
  }, []);

  // Fill the form from the stored settings (once, after they load).
  const hydrate = useCallback((plex) => {
    const parsed = parseUrl(plex.url);
    setClientId(plex.client_id || '');
    setUser(plex.user || null);
    setHostname(parsed.hostname);
    setPort(parsed.port);
    setSsl(plex.ssl != null ? plex.ssl : parsed.ssl);
    setSelectedLibraries(plex.libraries || []);
    setManualUrl(plex.plex_server_url || '');
    refreshConnInfo();
  }, [setClientId, refreshConnInfo]);

  const composeUrl = useCallback(
    () => `${ssl ? 'https' : 'http'}://${hostname.trim()}:${(port || DEFAULT_PORT).toString().trim()}`,
    [ssl, hostname, port],
  );

  const doDiscover = useCallback(async () => {
    setDiscovering(true);
    setDiscoverError('');
    try {
      const { servers: list } = await discoverServers();
      setServers(list || []);
      if (!list || list.length === 0) setDiscoverError('Keine Server gefunden');
      else if (!hostname) {
        // Auto-select the first server so the Bibliotheken tab works right after login.
        const server = list[0];
        const conn = server.connections.find((c) => c.https) || server.connections[0];
        if (conn) {
          setHostname(connHost(conn));
          setPort(String(conn.port));
          setSsl(Boolean(conn.https));
          setSelectedServer(server.name);
        }
      }
    } catch (e) {
      setDiscoverError(e.message || 'Serversuche fehlgeschlagen');
    } finally {
      setDiscovering(false);
    }
  }, [hostname]);

  const onSelectServer = (name) => {
    const server = servers.find((s) => s.name === name);
    if (!server || !server.connections.length) return;
    const conn = server.connections.find((c) => c.https) || server.connections[0];
    setHostname(connHost(conn));
    setPort(String(conn.port));
    setSsl(Boolean(conn.https));
    setSelectedServer(name);
  };

  const doTest = useCallback(async () => {
    setTesting(true);
    setTestError('');
    setTestResult(null);
    const url = composeUrl();
    if (url !== testedUrl.current) { setSections([]); setTvSections([]); } // another server's list
    testedUrl.current = url;
    try {
      const res = await testConnection({ url, ssl });
      setTvSections(res.tv_sections || []);
      setTestResult(res);
      setSections(res.library_sections || []);
    } catch (e) {
      setTestError(e.message || 'Verbindung fehlgeschlagen');
    } finally {
      setTesting(false);
    }
  }, [composeUrl, ssl]);

  const buildPatch = () => ({
    plex: { url: composeUrl(), ssl, libraries: selectedLibraries, plex_server_url: manualUrl.trim() },
  });

  const doSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await saveSettings(buildPatch());
      setSaved(true);
      onConnected?.();
      refreshConnInfo();
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setTestError(e.message || 'Speichern fehlgeschlagen');
    } finally {
      setSaving(false);
    }
  };

  const toggleLibrary = (id) => {
    setSelectedLibraries((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const doSync = async () => {
    setSyncing(true);
    setSyncError('');
    setSyncResult(null);
    try {
      await saveSettings(buildPatch());
      const res = await refreshLibrary();
      setSyncResult(res);
      onConnected?.();
    } catch (e) {
      setSyncError(e.message || 'Synchronisierung fehlgeschlagen');
    } finally {
      setSyncing(false);
    }
  };

  const doLogout = async () => {
    try { await plexLogout(); } catch { /* ignore */ }
    setUser(null);
    setServers([]);
    setSelectedServer('');
    setSections([]);
    setTvSections([]);
    setTestResult(null);
    showToast('success', 'Abgemeldet');
  };

  // Auto-discover servers once logged in (State 2 "on mount").
  useEffect(() => {
    if (user && servers.length === 0 && !discovering) doDiscover();
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reflect the already-active server in the dropdown: once the list is known,
  // match the saved hostname to a server by its connection host. Runs after
  // discovery and on reload so the <select> shows the active server, not a blank.
  useEffect(() => {
    if (!servers.length || !hostname) return;
    const match = servers.find((s) => s.connections?.some((c) => connHost(c) === hostname));
    if (match && match.name !== selectedServer) setSelectedServer(match.name);
  }, [servers, hostname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load movie sections when the Bibliotheken tab is shown and a host is known.
  useEffect(() => {
    if (section !== 'bibliotheken' || !user || !hostname || testing) return;
    if (sections.length === 0 || composeUrl() !== testedUrl.current) doTest();
  }, [section, hostname, user]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    user, login, hydrate, doLogout,
    hostname, setHostname, port, setPort, ssl, setSsl, manualUrl, setManualUrl, connInfo,
    servers, selectedServer, onSelectServer, discovering, discoverError, doDiscover,
    testing, testResult, testError, doTest,
    sections, tvSections, selectedLibraries, toggleLibrary,
    saving, saved, doSave, syncing, syncResult, syncError, doSync,
  };
}
