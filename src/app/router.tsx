import { lazy, Suspense } from "react";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { AuthGate } from "../components/auth/AuthGate";

const OverviewPage = lazy(() =>
  import("../features/dashboard/OverviewPage").then((module) => ({
    default: module.Overview,
  })),
);
const UsersPage = lazy(() =>
  import("../features/users/UsersPage").then((module) => ({
    default: module.UsersPage,
  })),
);
const EducationPage = lazy(() =>
  import("../features/education/EducationPage").then((module) => ({
    default: module.EducationPage,
  })),
);
const MedicinesPage = lazy(() =>
  import("../features/medicines/MedicinesPage").then((module) => ({
    default: module.MedicinesPage,
  })),
);
const QuizzesPage = lazy(() =>
  import("../features/quizzes/QuizzesPage").then((module) => ({
    default: module.QuizzesPage,
  })),
);

function PageLoader() {
  return (
    <div className="page-loading">
      <span className="spinner" /> Memuat halaman…
    </div>
  );
}
function RouterShell() {
  return (
    <AuthGate>
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    </AuthGate>
  );
}

const rootRoute = createRootRoute({ component: RouterShell });
const overviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: OverviewPage,
});
const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/users",
  component: UsersPage,
});
const educationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/education",
  component: EducationPage,
});
const medicinesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/medicines",
  component: MedicinesPage,
});
const quizzesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/quizzes",
  component: QuizzesPage,
});
const routeTree = rootRoute.addChildren([
  overviewRoute,
  usersRoute,
  educationRoute,
  medicinesRoute,
  quizzesRoute,
]);

export const router = createRouter({ routeTree, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
