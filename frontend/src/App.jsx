import { lazy } from "react";
import { createBrowserRouter, Navigate, RouterProvider, useNavigate } from "react-router-dom";
import { ProjectProvider } from "./hooks/useProjectStore";
import { UserTypeProvider, useUserType } from "./context/UserTypeContext";
import Shell from "./shell/Shell";
import Start from "./shell/Start";

const Planner = lazy(() => import("./planner/Planner"));
const Home = lazy(() => import("./people/Home"));
const Builders = lazy(() => import("./people/Builders"));
const Messages = lazy(() => import("./people/Messages"));
const Reviews = lazy(() => import("./people/Reviews"));
const Jobs = lazy(() => import("./people/Jobs").then((m) => ({ default: m.Jobs })));
const Requests = lazy(() => import("./people/Jobs").then((m) => ({ default: m.Requests })));
const Job = lazy(() => import("./people/Jobs").then((m) => ({ default: m.Job })));
const Editor = lazy(() => import("./editor/Editor"));
const HouseScreen = lazy(() => import("./house/HouseScreen"));
const BuildScreen = lazy(() => import("./project/BuildScreen"));
const LandScreen = lazy(() => import("./project/LandScreen"));
const ScheduleScreen = lazy(() => import("./project/Schedule"));
const SummaryScreen = lazy(() => import("./project/SummaryScreen"));

function Message({ title, children, action, to }) {
  const navigate = useNavigate();
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{children}</p>
      <button type="button" className="primary" onClick={() => navigate(to)}>{action}</button>
    </div>
  );
}

/** Builders review a client’s plan. Only the client changes it. */
function RequireHomeowner({ children }) {
  const { isBuilder } = useUserType();
  return isBuilder
    ? <Message title="Only the client can edit this plan" action="Go to jobs" to="/builderdashboard">You can see it from the job page, or switch to Residential.</Message>
    : children;
}

const router = createBrowserRouter([
  { path: "/", element: <Start /> },
  {
    element: <Shell />,
    children: [
      { path: "dashboard", element: <Home /> },
      { path: "projects", element: <Navigate to="/dashboard" replace /> },
      { path: "browse", element: <Builders /> },
      { path: "chat", element: <Messages /> },
      ...[["plan", Planner], ["develop", Editor], ["preview3d", HouseScreen], ["edit", BuildScreen], ["feasibility", LandScreen], ["schedule", ScheduleScreen], ["executive", SummaryScreen]]
        .map(([path, Screen]) => ({ path, element: <RequireHomeowner><Screen /></RequireHomeowner> })),
      { path: "builderdashboard", element: <Jobs /> },
      { path: "builderrequests", element: <Requests /> },
      { path: "builderchat", element: <Messages key="builder" /> },
      { path: "builderreviews", element: <Reviews /> },
      { path: "client-project/:id", element: <Job /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return (
    <UserTypeProvider>
      <ProjectProvider>
        <RouterProvider router={router} />
      </ProjectProvider>
    </UserTypeProvider>
  );
}
