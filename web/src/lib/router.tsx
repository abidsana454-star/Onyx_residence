"use client";

/**
 * Thin adapter so the explorer components keep their react-router style API
 * (Link to=, NavLink, useNavigate, …) while routing is done by Next.js App Router.
 */
import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, type ComponentProps, type ReactNode } from "react";

type LinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & { to: string; replace?: boolean };

export function Link({ to, ...rest }: LinkProps) {
  return <NextLink href={to} {...rest} />;
}

type NavLinkProps = Omit<LinkProps, "className" | "children"> & {
  className?: string | ((s: { isActive: boolean }) => string);
  children?: ReactNode | ((s: { isActive: boolean }) => ReactNode);
  end?: boolean;
};

export function NavLink({ to, className, children, end, ...rest }: NavLinkProps) {
  const pathname = usePathname() ?? "/";
  const path = to.split(/[?#]/)[0]; // links may carry a query (e.g. the unit-list filters)
  const isActive = end ? pathname === path : pathname === path || pathname.startsWith(path + "/");
  return (
    <NextLink
      href={to}
      aria-current={isActive ? "page" : undefined}
      className={typeof className === "function" ? className({ isActive }) : className}
      {...rest}
    >
      {typeof children === "function" ? children({ isActive }) : children}
    </NextLink>
  );
}

export function useNavigate() {
  const router = useRouter();
  return useCallback((to: string | number, opts?: { replace?: boolean }) => {
    if (typeof to === "number") {
      if (to < 0) router.back();
      else router.forward();
      return;
    }
    if (opts?.replace) router.replace(to);
    else router.push(to);
  }, [router]);
}

export function useLocation() {
  const pathname = usePathname() ?? "/";
  return { pathname };
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>(): T {
  return (useNextParams() ?? {}) as unknown as T;
}

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [router, to, replace]);
  return null;
}
