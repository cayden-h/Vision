import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useUserType } from "../context/UserTypeContext";
import { builderRequestsApi } from "../services/api";
import { useLive } from "../project/useRecord";
import { useProject } from "../hooks/useProjectStore";
import "./shell.css";

const MENU = {
  homeowner: [["/dashboard", "Projects"], ["/plan", "New plan"], ["/browse", "Find a builder"], ["/chat", "Messages"]],
  builder: [["/builderdashboard", "Jobs"], ["/builderrequests", "Requests"], ["/builderchat", "Messages"], ["/builderreviews", "Reviews"]],
};
/** One project, in the order people work through it. */
const STEPS = [
  ["/develop", "Floor plan"], ["/preview3d", "3D home"], ["/edit", "Build and cost"],
  ["/feasibility", "Land"], ["/schedule", "Schedule"], ["/executive", "Summary"],
];

export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20V11l9-7 9 7v9" /></svg>
      Vision
    </span>
  );
}

export function SideSwitch() {
  const { isBuilder, setHomeowner, setBuilder } = useUserType();
  const navigate = useNavigate();
  const go = (builder) => { builder ? setBuilder() : setHomeowner(); navigate(builder ? "/builderdashboard" : "/dashboard"); };
  return (
    <div className="side-switch" role="group" aria-label="Which side of Vision">
      <button type="button" aria-pressed={!isBuilder} onClick={() => go(false)}>Residential</button>
      <button type="button" aria-pressed={isBuilder} onClick={() => go(true)}>Builder</button>
    </div>
  );
}

export default function Shell() {
  const { isBuilder, userType, setHomeowner, setBuilder } = useUserType();
  const { projectName } = useProject();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const inProject = !isBuilder && STEPS.some(([path]) => path === pathname);
  const pending = useLive(() => builderRequestsApi.allPending())?.length || 0;

  // A link to a Builder page shows the Builder side, whichever side was open before.
  const side = pathname.startsWith("/client-project") || MENU.builder.some(([to]) => to === pathname) ? "builder" : MENU.homeowner.some(([to]) => to === pathname) || !userType ? "homeowner" : userType;
  useEffect(() => { if (side !== userType) (side === "builder" ? setBuilder : setHomeowner)(); }, [side, userType]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOpen(false); document.querySelector(".shell-steps .active")?.scrollIntoView({ inline: "center", block: "nearest" }); }, [pathname]);

  return (
    <div className="shell">
      <header className="shell-bar">
        <NavLink to="/" aria-label="Vision start page"><Logo /></NavLink>
        <button type="button" className="shell-menu" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
        <nav className={open ? "is-open" : ""} aria-label="Main">
          {MENU[isBuilder ? "builder" : "homeowner"].map(([to, label]) => (
            <NavLink key={to} to={to} data-text={label} className={to === "/dashboard" && inProject ? "active" : undefined}>
              <span>{label}</span>
              {label === "Requests" && pending > 0 && <b>{pending}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="shell-end"><SideSwitch /></div>
      </header>
      {inProject && (
        <nav className="shell-steps" aria-label={`Steps for ${projectName}`}>
          <strong>{projectName}</strong>
          <div>{STEPS.map(([to, label]) => <NavLink key={to} to={to} data-text={label}><span>{label}</span></NavLink>)}</div>
        </nav>
      )}
      <main className="shell-main"><Suspense fallback={null}><Outlet /></Suspense></main>
    </div>
  );
}
