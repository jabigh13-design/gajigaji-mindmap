import type { RouteObject } from "react-router";
import App from "./App";
import TeacherGate from "./components/TeacherGate";
import Home from "./pages/Home";
import Student from "./pages/Student";
import Teacher from "./pages/Teacher";
import TeacherLive from "./pages/TeacherLive";

// Every page of the app is listed here, and only here. main.tsx builds the router from this
// array and exposes it as window.__baze.routes so the BAZE preview can list the pages.
export const routes: RouteObject[] = [
  {
    element: <App />,
    children: [
      { index: true, element: <Home /> },
      {
        path: "teacher",
        element: <TeacherGate />,
        children: [
          { index: true, element: <Teacher /> },
          { path: ":id", element: <TeacherLive /> },
        ],
      },
      { path: "c/:code", element: <Student /> },
      { path: "*", element: <Home /> },
    ],
  },
];
