import { useNavigate } from "react-router-dom";
import { useUserType } from "../context/UserTypeContext";
import { Logo } from "./Shell";
import "./shell.css";

export default function Start() {
  const navigate = useNavigate();
  const { setHomeowner, setBuilder } = useUserType();
  const go = (set, to) => () => { set(); navigate(to); };
  return (
    <div className="start">
      <header><Logo /></header>
      <main>
        <h1>See what you can build for your budget</h1>
        <div className="start-sides">
          <button type="button" onClick={go(setHomeowner, "/plan")}>
            <strong>Residential</strong>
            <span>Set a budget, shape the floor plan, and walk through your home.</span>
          </button>
          <button type="button" onClick={go(setBuilder, "/builderdashboard")}>
            <strong>Builder</strong>
            <span>Review client requests, plans, schedules and messages.</span>
          </button>
        </div>
      </main>
    </div>
  );
}
