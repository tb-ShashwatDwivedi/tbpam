import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Bell,
  User,
  LogOut,
  Search,
  Command,
  Shield,
  Users,
  AlertTriangle,
  Settings,
  BadgeCheck,
  ExternalLink,
  Book,
  BadgeQuestionMark,
} from "lucide-react";
import { successModal } from "../../../helper/swalModal";
import ThemeToggle from "../ThemeToggle";
import CommandPalette from "../CommandPalette";
import { useUser } from "../contexts/UserContext";
import FormSelect from "../FormSelect";
import LicensePanel from "../license/LicensePanel";
import { fetchConfig } from "../../../config";

export default function Header({ onLogout, onNavigate, config, productName }) {
  const { user, logout } = useUser();
  const logoutInProgressRef = useRef(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isProductsDropdownOpen, setIsProductsDropdownOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(() => {
    return getCategoryFromRoute() || "Threat";
  });
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isLicenseOpen, setIsLicenseOpen] = useState(false);
  const [hasEpsViolation, setHasEpsViolation] = useState(false);
  const [products, setProducts] = useState({
    Threat: [],
    Identity: [],
    Others: [],
    Risk: [],
  });
  const isPam = localStorage.getItem("isPam") //checking if pam is enabled
  const { isAuthenticated } = useUser();
  const [epsData, setEpsData] = useState(null);
  const [maxEps, setMaxEps] = useState(localStorage.getItem('maxSiemEps') ? parseInt(localStorage.getItem('maxSiemEps')) : 0);
  const token = useMemo(() => localStorage.getItem('access_token') || '', []);
  const [showTbWiki, setShowTbWiki] = useState(() => {
    const saved = localStorage.getItem("show_tbwiki");
    return saved !== null ? JSON.parse(saved) : true;
  });

  const toggleTbWiki = () => {
    setShowTbWiki(prev => {
      const next = !prev;
      localStorage.setItem("show_tbwiki", JSON.stringify(next));
      return next;
    });
  };


  // TODO: change this to your actual target URL
  const handleOpenExternalTool = () => {
    const targetUrl = "https://tbwiki.tech-bridge.biz"; // <- set your URL here
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  };

  const [currentPath, setCurrentPath] = useState(
    typeof window !== "undefined" ? window.location.pathname : ""
  );
  // const loadEpsStats = async () => {
  //   try {
  //     const cfg = await fetchConfig();
  //     const baseUrl = cfg?.BACKEND_URL?.replace(/\/$/, '') || '';

  //     const res = await fetch(`https://192.168.1.88:3001/v1/eps`, {
  //       headers: {
  //         Authorization: `Bearer ${token}`,
  //         'Content-Type': 'application/json'
  //       }
  //     });

  //     if (!res.ok) throw new Error('Failed to fetch EPS');

  //     const data = await res.json();
  //     if (data.currentEPS > maxEps) {
  //       setMaxEps(data.currentEPS);
  //       localStorage.setItem('maxSiemEps', data.currentEPS.toString());
  //     }
  //     setEpsData(data);
  //     setHasEpsViolation(data.breached);
  //   } catch (e) {
  //     console.error('EPS fetch error', e);
  //   }
  // };
  // useEffect(() => {
  //   loadEpsStats();
  // }, []);

  // useEffect(() => {
  //   const es = new EventSource(
  //     'https://192.168.1.88:5001/tbsiem/eps/Monitoring'
  //   );

  //   es.onopen = () => {
  //     console.log(' EPS SSE connected');
  //   };

  //   es.addEventListener('eps', (event) => {
  //     const data = JSON.parse(event.data);
  //     console.log(' EPS SSE data:', data);

  //     setMaxEps((prev) => {
  //       if (data.currentEPS > prev) {
  //         localStorage.setItem('maxSiemEps', data.currentEPS.toString());
  //         return data.currentEPS;
  //       }
  //       return prev;
  //     });

  //     setEpsData(data);
  //     setHasEpsViolation(data.breached);
  //   });

  //   es.onerror = (err) => {
  //     console.error(' EPS SSE error', err);
  //     es.close();
  //   };

  //   return () => es.close();
  // }, []);


  // Update selected category based on current route
  useEffect(() => {
    if (logoutInProgressRef.current) return;
    if (!isAuthenticated) window.location.href = "/login";
  }, [isAuthenticated]);

  const parseConfigProducts = async () => {
    try {
      // If config prop is passed, use it; otherwise fetch from config
      let configData;
      configData = await fetchConfig();
      configData = JSON.parse(configData.Configuration);



      const products = {
        Threat: [],
        Identity: [],
        Others: [],
        Risk: [],
      };
      if (Array.isArray(configData)) {
        configData.forEach((item) => {
          if (item.siem) {
            if (item.siem.comprehensive === "1") products.Threat.push("tbSIEM");
          }
          if (item.va === "1") products.Risk.push("tbVA");
          if (item.patch === "1") products.Risk.push("tbPatch");
          if (item.nac === "1") products.Identity.push("tbNAC");
          if (item.iam === "1") products.Identity.push("tbIAM");
          if (item.ueba === "1") products.Threat.push("tbUEBA");
          if (item.pam === "1") products.Identity.push("tbPAM");
          if (item.third === "1") products.Others.push("Third Party");
          if (item.soar === "1") products.Threat.push("tbSOAR");
        });
      }
      return products;
    } catch (error) {
      console.error("Error parsing config:", error);
      return {
        Threat: [],
        Identity: [],
        Others: [],
        Risk: [],
      };
    }
  };

  function getProductFromRoute(pathname) {
    if (!pathname) return null;
    const routeToProduct = {
      "/siem": "tbSIEM",
      "/ueba": "tbUEBA",
      "/soar": "tbSOAR",
      "/nac": "tbNAC",
      "/iam": "tbIAM",
      "/pam": "tbPAM",
      "/va": "tbVA",
      "/patch": "tbPatch",
      "/thirdParty": "Third Party",
    };
    // Check if pathname starts with any route
    for (const [route, product] of Object.entries(routeToProduct)) {
      if (pathname.startsWith(route)) {
        return product;
      }
    }
    return null;
  }

  // Get category from product
  function getCategoryFromProduct(product) {
    if (!product) return null;
    const productToCategory = {
      tbSIEM: "Threat",
      tbUEBA: "Threat",
      tbSOAR: "Threat",
      tbNAC: "Identity",
      tbIAM: "Identity",
      tbPAM: "Identity",
      tbVA: "Risk",
      tbPatch: "Risk",
      "Third Party": "Others",
    };
    return productToCategory[product] || null;
  }

  // Get category from current route
  function getCategoryFromRoute() {
    if (typeof window === "undefined") return null;
    const pathname = window.location.pathname;
    const product = getProductFromRoute(pathname);
    return getCategoryFromProduct(product);
  }
  useEffect(() => {
    const updatePath = () => {
      setCurrentPath(window.location.pathname);
    };

    window.addEventListener("popstate", updatePath);

    // Patch pushState & replaceState (important for MF routing)
    const originalPush = history.pushState;
    const originalReplace = history.replaceState;

    history.pushState = function (...args) {
      originalPush.apply(this, args);
      updatePath();
    };

    history.replaceState = function (...args) {
      originalReplace.apply(this, args);
      updatePath();
    };

    return () => {
      window.removeEventListener("popstate", updatePath);
      history.pushState = originalPush;
      history.replaceState = originalReplace;
    };
  }, []);

  useEffect(() => {
    const categoryFromRoute = getCategoryFromRoute();
    if (categoryFromRoute) {
      setSelectedCategory(categoryFromRoute);
      localStorage.setItem("selectedCategory", categoryFromRoute);
    }
  }, [currentPath]);


  // Resolve app route for a given product key
  function getRouteForProduct(product) {
    switch (product) {
      case "tbSIEM":
        return "/siem";
      case "tbUEBA":
        return "/ueba";
      case "tbSOAR":
        return "/soar";
      case "tbNAC":
        return "/nac";
      case "tbIAM":
        return "/iam";
      case "tbPAM":
        return "/pam";
      case "tbVA":
        return "/va";
      case "tbPatch":
        return "/patch";
      case "Third Party":
        return "/thirdParty";
      default:
        return null;
    }
  }

  // Map product to display label and icon (image substitute)
  function getProductMeta(product) {
    // Reuse existing icons; swap with images if available later
    switch (product) {
      case "tbSIEM":
        return { label: "tbSIEM", icon: <Shield className="h-3.5 w-3.5" /> };
      case "tbUEBA":
        return { label: "tbUEBA", icon: <Users className="h-3.5 w-3.5" /> };
      case "tbSOAR":
        return { label: "tbSOAR", icon: <Settings className="h-3.5 w-3.5" /> };
      case "tbNAC":
        return { label: "tbNAC", icon: <Users className="h-3.5 w-3.5" /> };
      case "tbIAM":
        return { label: "tbIAM", icon: <Users className="h-3.5 w-3.5" /> };
      case "tbPAM":
        return { label: "tbPAM", icon: <Shield className="h-3.5 w-3.5" /> };
      case "tbVA":
        return {
          label: "tbVA",
          icon: <AlertTriangle className="h-3.5 w-3.5" />,
        };
      case "tbPatch":
        return { label: "tbPatch", icon: <Settings className="h-3.5 w-3.5" /> };
      default:
        return { label: product, icon: <Settings className="h-3.5 w-3.5" /> };
    }
  }

  // Keyboard shortcut for command palette (Ctrl/Cmd + K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      }
    };

    const loadProducts = async () => {
      const productsData = await parseConfigProducts();
      console.log("productsData in header", productsData);
      setProducts(productsData);
    };
    loadProducts();
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Click outside to close products dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        isProductsDropdownOpen &&
        !event.target.closest(".products-dropdown")
      ) {
        setIsProductsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isProductsDropdownOpen]);

  // Click outside to close user dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isUserDropdownOpen && !event.target.closest(".user-dropdown")) {
        setIsUserDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isUserDropdownOpen]);

  const handleLogout = async () => {
    logoutInProgressRef.current = true;
    if (onLogout) {
      onLogout();
    } else {
      try {
        await logout();
        await successModal("Success!", "Logged out successfully");
        if (onNavigate) {
          onNavigate("/login");
        }
      } catch (error) {
        console.error("Logout error:", error);
        // Still try to navigate to login even if logout fails
        if (onNavigate) {
          onNavigate("/login");
        }
      }
    }
  };



  return (
    <>
      <header className="bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between px-6 py-[0.55rem]">
          <div className="flex items-center gap-2">
            {!isPam && 
            <>
            {/* Category Select */}
            <div className="w-[17vw]">
              <FormSelect
                value={selectedCategory}
                onChange={(e) => {
                  const newCategory = e.target.value;
                  setSelectedCategory(newCategory);
                }}
                options={[
                  { value: "Threat", label: "Threat Management" },
                  { value: "Identity", label: "Identity Management" },
                  { value: "Risk", label: "Risk Management" },
                  { value: 'Others', label: 'Others' },
                ]}
                size="sm"
                className="font-semibold italic"
                placeholder={null}
              />
            </div>
            <div className="flex items-center gap-3 max-w-[40vw] overflow-x-auto">
              {(products?.[selectedCategory] || []).length === 0 && (
                <span className="text-xs text-gray-400 dark:text-gray-500">
                  No products
                </span>
              )}
              {(products?.[selectedCategory] || []).map((product, index) => {
                const route = getRouteForProduct(product);
                const isDisabled = !route;
                const isActive = !isDisabled && currentPath.startsWith(route);
                const baseClasses =
                  "px-3 py-1 text-xs rounded-full transition-colors whitespace-nowrap border";
                const activeClasses =
                  "font-semibold text-white bg-indigo-600 dark:bg-indigo-500 border-indigo-600 dark:border-indigo-500";
                const inactiveClasses =
                  "font-medium text-indigo-700 bg-indigo-100 dark:bg-indigo-900/20 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-200 dark:hover:bg-indigo-900/40";
                const disabledClasses =
                  "font-medium text-gray-400 bg-gray-100 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700 cursor-not-allowed pointer-events-none";
                const finalClasses = `${baseClasses} ${isDisabled
                  ? disabledClasses
                  : isActive
                    ? activeClasses
                    : inactiveClasses
                  }`;

                return (
                  <button
                    key={`${selectedCategory}-${index}`}
                    onClick={() => {
                      if (!isDisabled && route && onNavigate) onNavigate(route);
                    }}
                    className={finalClasses}
                    disabled={isDisabled}
                    title={
                      isDisabled ? "Unavailable" : isActive ? "Current" : "Open"
                    }
                    aria-disabled={isDisabled}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span>{getProductMeta(product).label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            </>
          }

          </div>
          
          

          <div className="flex items-center space-x-2">
            {/* Selected category products row */}

            <ThemeToggle />

            {/* Search Bar near notifications */}
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="flex items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-colors group min-w-[200px]"
              title="Search pages and actions (Ctrl+K)"
            >
              <Search className="h-4 w-4 mr-2 text-gray-700 dark:text-gray-300" />
              <span className="flex-1 text-left">Search...</span>
              <div className="flex items-center space-x-1 text-xs text-gray-700 dark:text-gray-300">
                <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 rounded border border-gray-200 dark:border-gray-600 font-mono">
                  <Command className="h-2.5 w-2.5" />
                </kbd>
                <span>K</span>
              </div>
            </button>

            <div className="flex  justify-center">
              {!isPam && 
              <button className="p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors">
                <Bell className="h-5 w-5" />
              </button>
              }

              {/* External Tool Icon - opens in new tab */}
              {
                showTbWiki && (
                  <button
                    onClick={handleOpenExternalTool}
                    className="p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                    title="Open tbwiki"
                  >
                    <BadgeQuestionMark className="h-5 w-5" />
                  </button>

                )
              }


              {/* License Icon */}
              {/* <button
              onClick={() => setIsLicenseOpen(true)}
              className="relative p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
              title="License information"
            >
              <BadgeCheck className="h-5 w-5" />
              {hasEpsViolation && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-gray-900" />
              )}
            </button> */}
              <button
                onClick={() => setIsLicenseOpen(true)}
                className="p-2 pt-3 pb-0.5 text-gray-400 hover:text-gray-600
             dark:text-gray-300 dark:hover:text-gray-100
             hover:bg-gray-100 dark:hover:bg-gray-800
             rounded-full transition-colors"
                title="License information"
              >
                <span className="relative inline-flex">
                  <BadgeCheck className="h-5 w-5" />

                  {hasEpsViolation && (
                    <span
                      className="absolute -top-1 -right-1 h-2.5 w-2.5
                   rounded-full bg-red-500
                   ring-2 ring-white dark:ring-gray-900"
                    />
                  )}
                </span>
              </button>
            </div>
            


            <div className="flex items-center space-x-3 relative user-dropdown">
              <div className="flex items-center space-x-2">
                <div className="relative">
                  <div
                    className="w-8 h-8 bg-blue-600 dark:bg-blue-500 rounded-full flex items-center justify-center cursor-pointer"
                    onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
                    title="User menu"
                  >
                    <User className="h-4 w-4 text-white" />
                  </div>
                  {/* Status indicator */}
                  <div
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-900 ${user?.user_active_status === "inactive"
                      ? "bg-red-500"
                      : "bg-green-500"
                      }`}
                    title={
                      user?.user_active_status === "inactive"
                        ? "Inactive"
                        : "Active"
                    }
                  ></div>
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {user?.username || user?.name || "User"}
                  </span>
                  <span
                    className={`text-xs font-medium ${user?.user_active_status === "inactive"
                      ? "text-red-600 dark:text-red-400"
                      : "text-green-600 dark:text-green-400"
                      }`}
                  >
                    {user?.user_active_status === "inactive"
                      ? "Inactive"
                      : "Active"}
                  </span>
                </div>
              </div>

              {/* User Dropdown Menu */}
              {user?.roles?.includes("admin") && isUserDropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-50">
                  <div className="py-2">
                    <button
                      onClick={() => {
                        setIsUserDropdownOpen(false);
                        if (onNavigate) onNavigate("/settings");
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2"
                    >
                      <Users className="h-4 w-4" />
                      <span>User Settings</span>
                      <></>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTbWiki();
                      }}
                      title="tbWiki requires internet access"
                      className="w-full px-4 py-2 text-left text-sm
             text-gray-700 dark:text-gray-200
             hover:bg-gray-100 dark:hover:bg-gray-700
             flex items-center justify-between"
                    >
                      <div className="flex items-center space-x-2">
                        <BadgeQuestionMark className="h-4 w-4" />
                        <span>tbWiki Config</span>
                      </div>

                      {/* Switch */}
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors
      ${showTbWiki ? "bg-indigo-600" : "bg-gray-300 dark:bg-gray-600"}
    `}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform
        ${showTbWiki ? "translate-x-5" : "translate-x-1"}
      `}
                        />
                      </span>
                    </button>


                  </div>
                </div>
              )}

              <button
                onClick={handleLogout}
                className="p-2 text-gray-400 hover:text-red-600 dark:text-gray-300 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={onNavigate}
        productName={productName}
      />

      {/* License Panel */}
      <LicensePanel
        isOpen={isLicenseOpen}
        onClose={() => setIsLicenseOpen(false)}
        epsData={epsData}
        maxEps={maxEps}
      />
    </>
  );
}
