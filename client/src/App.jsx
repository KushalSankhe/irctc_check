import { useState } from "react";

/**
 * IRCTC Seat Scanner
 * Calls /api/... on the same origin — no CORS, no credentials tricks needed.
 * The server.js backend handles the actual IRCTC requests server-side.
 */

const BERTH_LABELS = {
  W: "Window", S: "Side", M: "Middle",
  U: "Upper", L: "Lower", SU: "Side Upper", SL: "Side Lower",
};
const BERTH_COLORS = {
  W: "#3b82f6", S: "#8b5cf6", M: "#f59e0b",
  U: "#10b981", L: "#ef4444", SU: "#6366f1", SL: "#ec4899",
};
const QUOTA_COLORS = {
  GN: "#475569", TQ: "#d97706", TTE: "#7c3aed",
  LD: "#db2777", PH: "#059669", HO: "#dc2626",
};

async function apiPost(endpoint, payload) {
  const res = await fetch(`/api/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export default function App() {
  const [trainNo, setTrainNo] = useState("12921");
  const [jDate, setJDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [boardingStation, setBoardingStation] = useState("BVI");
  const [fromStation, setFromStation] = useState("BVI");
  const [toStation, setToStation] = useState("PLG");

  const [trainInfo, setTrainInfo] = useState(null);
  const [coaches, setCoaches] = useState([]);
  const [selectedCoach, setSelectedCoach] = useState(null);
  const [filteredSeats, setFilteredSeats] = useState([]);
  const [allSeats, setAllSeats] = useState([]);

  const [loading, setLoading] = useState(false);
  const [coachLoading, setCoachLoading] = useState(false);
  const [error, setError] = useState(null);
  const [step, setStep] = useState(1);

  const fetchTrain = async () => {
    setError(null); setLoading(true);
    setTrainInfo(null); setCoaches([]); setSelectedCoach(null);
    setFilteredSeats([]); setAllSeats([]);
    try {
      const data = await apiPost("trainComposition", { trainNo, jDate, boardingStation });
      if (data.error) throw new Error(data.error);
      setTrainInfo(data);
      setCoaches(data.cdd || []);
      setStep(2);
    } catch (e) {
      setError(e.message || "Failed to fetch train data");
    } finally {
      setLoading(false);
    }
  };

  const fetchCoach = async (coachName, cls) => {
    setCoachLoading(true); setSelectedCoach(coachName);
    setFilteredSeats([]); setAllSeats([]);
    try {
      const data = await apiPost("coachComposition", {
        trainNo, boardingStation,
        remoteStation: trainInfo.remote,
        trainSourceStation: trainInfo.remote,
        jDate, coach: coachName, cls,
      });
      if (data.error) throw new Error(data.error);
      const berths = data.bdd || [];
      setAllSeats(berths);
      const free = berths.filter((b) => {
        if (!b.enable) return false;
        return !b.bsd.some((s) => s.occupancy === true && s.from === fromStation);
      });
      setFilteredSeats([...free].sort((a, b) => b.berthNo - a.berthNo));
      setStep(3);
    } catch (e) {
      setError(e.message || "Coach fetch failed");
    } finally {
      setCoachLoading(false);
    }
  };

  const Field = ({ label, value, setter, placeholder, type = "text", accent = "#3b82f6" }) => (
    <div>
      <div style={{ fontSize: "9px", color: "#64748b", letterSpacing: "2px", marginBottom: "6px" }}>{label}</div>
      <input type={type} value={value} onChange={(e) => setter(e.target.value)} placeholder={placeholder}
        style={{
          width: "100%", boxSizing: "border-box", background: "#060912",
          border: `1px solid ${accent}44`, borderRadius: "6px", padding: "10px 12px",
          color: accent === "#3b82f6" ? "#93c5fd" : "#86efac",
          fontSize: "13px", fontFamily: "monospace", outline: "none",
        }}
      />
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: "#070b14", fontFamily: "monospace", color: "#e2e8f0" }}>
      {/* Header */}
      <div style={{ background: "#0d1526", borderBottom: "1px solid #1e3a5f", padding: "16px 28px", display: "flex", alignItems: "center", gap: "14px" }}>
        <span style={{ fontSize: "22px" }}>🚆</span>
        <div>
          <div style={{ fontSize: "15px", fontWeight: "bold", color: "#93c5fd", letterSpacing: "3px" }}>IRCTC SEAT SCANNER</div>
          <div style={{ fontSize: "9px", color: "#334155", letterSpacing: "2px" }}>DIRECT IRCTC DATA · NO LOGIN REQUIRED · PUBLIC CHART</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: "6px", alignItems: "center" }}>
          {["SEARCH", "COACHES", "SEATS"].map((label, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <div style={{
                padding: "3px 10px", borderRadius: "12px", fontSize: "9px", letterSpacing: "1px",
                background: step > i + 1 ? "#1d4ed8" : step === i + 1 ? "#1d4ed855" : "transparent",
                border: `1px solid ${step >= i + 1 ? "#3b82f6" : "#1e293b"}`,
                color: step >= i + 1 ? "#93c5fd" : "#334155",
              }}>{label}</div>
              {i < 2 && <span style={{ color: "#1e293b", fontSize: "10px" }}>›</span>}
            </div>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: "900px", margin: "0 auto", padding: "28px 20px" }}>
        {/* Search */}
        <div style={{ background: "#0d1526", border: "1px solid #1e3a5f", borderRadius: "10px", padding: "24px", marginBottom: "20px" }}>
          <div style={{ fontSize: "10px", color: "#3b82f6", letterSpacing: "3px", marginBottom: "18px" }}>▸ TRAIN + SEGMENT</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "14px", marginBottom: "14px" }}>
            <Field label="TRAIN NUMBER" value={trainNo} setter={setTrainNo} placeholder="12921" />
            <Field label="JOURNEY DATE" value={jDate} setter={setJDate} type="date" />
            <Field label="BOARDING STATION" value={boardingStation} setter={setBoardingStation} placeholder="BVI" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "14px", alignItems: "end" }}>
            <Field label="FREE FROM (station)" value={fromStation} setter={setFromStation} placeholder="BVI" accent="#22c55e" />
            <Field label="FREE TO (station)" value={toStation} setter={setToStation} placeholder="PLG" accent="#22c55e" />
            <button onClick={fetchTrain} disabled={loading} style={{
              background: loading ? "#1e293b" : "#1d4ed8", border: "1px solid #3b82f6",
              borderRadius: "6px", padding: "10px 20px", color: "#93c5fd",
              cursor: loading ? "not-allowed" : "pointer", fontSize: "11px",
              letterSpacing: "2px", fontFamily: "monospace", whiteSpace: "nowrap",
            }}>{loading ? "⟳ LOADING…" : "▸ SEARCH"}</button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{ background: "#1a0808", border: "1px solid #ef444466", borderRadius: "8px", padding: "14px 18px", color: "#fca5a5", fontSize: "11px", marginBottom: "20px" }}>
            ⚠ {error}
          </div>
        )}

        {/* Coaches */}
        {trainInfo && (
          <div style={{ background: "#0d1526", border: "1px solid #1e3a5f", borderRadius: "10px", padding: "24px", marginBottom: "20px" }}>
            <div style={{ marginBottom: "16px" }}>
              <div style={{ fontSize: "10px", color: "#3b82f6", letterSpacing: "3px", marginBottom: "4px" }}>▸ SELECT COACH</div>
              <div style={{ fontSize: "17px", fontWeight: "bold", color: "#f1f5f9" }}>{trainInfo.trainName}</div>
              <div style={{ fontSize: "11px", color: "#475569", marginTop: "3px" }}>
                {trainInfo.from} → {trainInfo.to} · {trainInfo.trainStartDate}
                &nbsp;·&nbsp;Chart: {trainInfo.chartOneDate ? "✓ Done" : "Pending"}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px,1fr))", gap: "8px" }}>
              {coaches.map((c) => {
                const isSel = selectedCoach === c.coachName;
                const hasSeats = c.vacantBerths > 0;
                return (
                  <button key={c.coachName} onClick={() => fetchCoach(c.coachName, c.classCode)} disabled={coachLoading}
                    style={{
                      background: isSel ? "#1d4ed822" : "#060912",
                      border: `1px solid ${isSel ? "#3b82f6" : hasSeats ? "#22c55e33" : "#1e293b"}`,
                      borderRadius: "8px", padding: "12px 8px", cursor: coachLoading ? "not-allowed" : "pointer",
                      textAlign: "center", fontFamily: "monospace", outline: isSel ? "1px solid #3b82f6" : "none",
                    }}>
                    <div style={{ fontSize: "13px", fontWeight: "bold", color: isSel ? "#93c5fd" : "#e2e8f0" }}>{c.coachName}</div>
                    <div style={{ fontSize: "9px", color: "#475569", margin: "2px 0 8px", letterSpacing: "1px" }}>{c.classCode}</div>
                    <div style={{ fontSize: "20px", fontWeight: "bold", color: hasSeats ? "#22c55e" : "#ef4444" }}>{c.vacantBerths}</div>
                    <div style={{ fontSize: "8px", color: "#334155", letterSpacing: "1px" }}>VACANT</div>
                  </button>
                );
              })}
            </div>
            {coachLoading && <div style={{ textAlign: "center", marginTop: "16px", color: "#3b82f6", fontSize: "11px", letterSpacing: "2px" }}>⟳ LOADING BERTH DATA…</div>}
          </div>
        )}

        {/* Seats */}
        {selectedCoach && !coachLoading && (
          <div style={{ background: "#0d1526", border: "1px solid #1e3a5f", borderRadius: "10px", padding: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
              <div>
                <div style={{ fontSize: "10px", color: "#3b82f6", letterSpacing: "3px", marginBottom: "4px" }}>▸ FREE SEATS — COACH {selectedCoach}</div>
                <div style={{ fontSize: "12px", color: "#64748b" }}>
                  Segment <span style={{ color: "#86efac" }}>{fromStation}</span>
                  <span style={{ color: "#334155" }}> → </span>
                  <span style={{ color: "#86efac" }}>{toStation}</span> · sorted descending
                </div>
              </div>
              <div style={{ background: filteredSeats.length > 0 ? "#052e1688" : "#1a080888", border: `1px solid ${filteredSeats.length > 0 ? "#22c55e55" : "#ef444455"}`, borderRadius: "8px", padding: "10px 20px", textAlign: "center" }}>
                <div style={{ fontSize: "28px", fontWeight: "bold", lineHeight: 1, color: filteredSeats.length > 0 ? "#22c55e" : "#ef4444" }}>{filteredSeats.length}</div>
                <div style={{ fontSize: "8px", color: "#475569", letterSpacing: "2px", marginTop: "3px" }}>FREE / {allSeats.length}</div>
              </div>
            </div>

            {filteredSeats.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px", color: "#334155", fontSize: "13px", letterSpacing: "3px" }}>NO FREE SEATS FOR {fromStation} → {toStation}</div>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "36px 72px 130px 1fr 70px", gap: "12px", padding: "6px 14px", fontSize: "8px", color: "#334155", letterSpacing: "2px", borderBottom: "1px solid #1e3a5f", marginBottom: "6px" }}>
                  <div>#</div><div>BERTH</div><div>TYPE</div><div>SPLITS</div><div>QUOTA</div>
                </div>
                {filteredSeats.map((seat, idx) => {
                  const color = BERTH_COLORS[seat.berthCode] || "#6b7280";
                  return (
                    <div key={seat.berthNo} style={{ display: "grid", gridTemplateColumns: "36px 72px 130px 1fr 70px", gap: "12px", padding: "10px 14px", borderRadius: "6px", marginBottom: "3px", background: idx % 2 === 0 ? "#060912" : "transparent", alignItems: "center" }}
                      onMouseEnter={e => e.currentTarget.style.background = "#0f1e38"}
                      onMouseLeave={e => e.currentTarget.style.background = idx % 2 === 0 ? "#060912" : "transparent"}>
                      <div style={{ fontSize: "10px", color: "#334155" }}>{String(filteredSeats.length - idx).padStart(2, "0")}</div>
                      <div style={{ fontSize: "16px", fontWeight: "bold", color: "#93c5fd" }}>{seat.berthNo}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                        <div style={{ width: "10px", height: "10px", borderRadius: "3px", background: color, flexShrink: 0 }} />
                        <span style={{ fontSize: "10px", color: "#94a3b8" }}>{seat.berthCode} · {BERTH_LABELS[seat.berthCode] || seat.berthCode}</span>
                      </div>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {seat.bsd.map((s, i) => (
                          <span key={i} style={{ fontSize: "9px", background: s.occupancy ? "#ef444418" : "#22c55e18", border: `1px solid ${s.occupancy ? "#ef444433" : "#22c55e33"}`, borderRadius: "4px", padding: "2px 6px", color: s.occupancy ? "#fca5a5" : "#86efac" }}>
                            {s.from}→{s.to} {s.occupancy ? "✕" : "✓"}
                          </span>
                        ))}
                      </div>
                      <div style={{ fontSize: "9px", letterSpacing: "1px", textAlign: "center", color: QUOTA_COLORS[seat.bsd[0]?.quota] || "#475569", background: `${QUOTA_COLORS[seat.bsd[0]?.quota] || "#475569"}22`, borderRadius: "4px", padding: "2px 6px" }}>
                        {seat.bsd[0]?.quota}
                      </div>
                    </div>
                  );
                })}
                <div style={{ marginTop: "16px", paddingTop: "14px", borderTop: "1px solid #1e293b", display: "flex", gap: "14px", flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ fontSize: "8px", color: "#334155", letterSpacing: "2px" }}>BERTH TYPES:</span>
                  {Object.entries(BERTH_LABELS).map(([code, label]) => (
                    <div key={code} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <div style={{ width: "7px", height: "7px", borderRadius: "2px", background: BERTH_COLORS[code] || "#6b7280" }} />
                      <span style={{ fontSize: "8px", color: "#475569" }}>{code} = {label}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}