import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ReloadIcon,
  LockClosedIcon,
  PersonIcon,
  InfoCircledIcon,
} from "@radix-ui/react-icons";
import {
  generateCaptcha,
  tb_logo,
  FormInput,
  useSharedUser,
  Footer,
  getTbiamRealms,
  getTbiamAuthUrl,
  getLdapProviders,
  mfaFetchEnrollment,
  mfaVerifyEnrollment,
  mfaVerifyLogin,
} from "@tb/cybersio-platform-shared";
import loginBg from "../../../public/login_bg2.png";
 
function Login(props) {
  const { login, applyCyberSioLoginSession } = useSharedUser();
  const navigate = useNavigate();
  const location = useLocation();
  const [captchaValue, setCaptchaValue] = useState(generateCaptcha());
  const [inputCaptcha, setInputCaptcha] = useState("");
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [isSsoLoading, setIsSsoLoading] = useState(false);
  const [loginError, setError] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [loginValue, setLoginValue] = useState("");
  const [passwordValue, setPasswordValue] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const isPam = localStorage.getItem("isPam")
  const [localIP, setLocalIP] = useState(null)
  const [_, setLoading] = useState(false)
  const [showTotpModal, setShowTotpModal] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [totpValue, setTotpValue] = useState("")
  const [totpData, setTotpData] = useState(null);
  const [totpError, setTotpError] = useState("");
  const [hideQr, setHideQr] = useState(false);
  const [cybersioMfaMode, setCybersioMfaMode] = useState(null);
  const [cybersioMfaToken, setCybersioMfaToken] = useState("");
  const [cybersioMfaQr, setCybersioMfaQr] = useState("");
  const [cybersioMfaOtp, setCybersioMfaOtp] = useState("");
  const [cybersioMfaError, setCybersioMfaError] = useState("");
  const [useLdap, setUseLdap] = useState(false);
  const [ldapProviders, setLdapProviders] = useState([]);
  const [selectedLdapProvider, setSelectedLdapProvider] = useState("");
  const [ldapProvidersLoading, setLdapProvidersLoading] = useState(false);
  const [ldapProvidersError, setLdapProvidersError] = useState(null);
 
  const isPrivateIP = (ip) => {
    if (!ip) return false
    if (ip.startsWith('192.168.')) return true
    if (ip.startsWith('10.')) return true
    if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return true
    return false
  }
 
  const getLocalIP = () => {
    return new Promise(async (resolve, reject) => {
      try {
        let stream = null
        try {
          // Create a silent audio track (won't ask for permission in most browsers)
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false
            },
            video: false
          })
        } catch (mediaError) {
          console.warn('⚠️ Could not get media stream, trying without:', mediaError.message)
        }
 
        const config = {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' }
          ]
        }
 
        const pc = new RTCPeerConnection(config)
 
        // Add audio track if we got it (triggers better ICE gathering)
        if (stream) {
          stream.getTracks().forEach(track => {
            pc.addTrack(track, stream)
          })
        } else {
          // Fallback: create data channel
          pc.createDataChannel('')
        }
 
        const privateIPs = new Set()
        let resolved = false
 
        pc.onicecandidate = (event) => {
          if (!event || !event.candidate || !event.candidate.candidate) {
            return
          }
 
          const candidate = event.candidate.candidate
          console.log('ICE Candidate:', candidate)
 
          const ipRegex = /([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})/g
          const matches = candidate.match(ipRegex)
 
          if (matches) {
            matches.forEach(ip => {
              if (isPrivateIP(ip)) {
                privateIPs.add(ip)
 
                if (!resolved) {
                  resolved = true
 
                  // Stop media stream
                  if (stream) {
                    stream.getTracks().forEach(track => track.stop())
                  }
 
                  pc.close()
                  resolve(ip)
                }
              }
            })
          }
        }
 
        pc.onicegatheringstatechange = () => {
 
          if (pc.iceGatheringState === 'complete' && !resolved) {
            if (privateIPs.size > 0) {
              resolved = true
 
              if (stream) {
                stream.getTracks().forEach(track => track.stop())
              }
 
              pc.close()
              resolve(Array.from(privateIPs)[0])
            }
          }
        }
 
        // Create offer to start ICE gathering
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
 
        // Timeout
        setTimeout(() => {
          if (!resolved) {
            if (stream) {
              stream.getTracks().forEach(track => track.stop())
            }
 
            if (privateIPs.size > 0) {
              resolved = true
              pc.close()
              resolve(Array.from(privateIPs)[0])
            } else {
              pc.close()
              reject(new Error('No private IP found'))
            }
          }
        }, 5000)
 
      } catch (error) {
        console.error('Error in getLocalIP:', error)
        reject(error)
      }
    })
  }
 
 
 
  const detectIPs = async () => {
    setLoading(true)
 
    try {
      // Get local IP
      const local = await getLocalIP()
      setLocalIP(local)
 
 
 
    } catch (error) {
      console.log(error)
    } finally {
      setLoading(false)
    }
  }
 
  useEffect(() => {
    detectIPs()
  }, [])
 
 
 
  const [realms, setRealms] = useState([]);
  /** Default `master` so SSO works even if the realms API fails or returns []. */
  const [selectedRealm, setSelectedRealm] = useState("master");
  const [realmsLoading, setRealmsLoading] = useState(false);
  const [realmsError, setRealmsError] = useState(null);
 
  useEffect(() => {
    if (loginError) {
      setCaptchaValue(generateCaptcha());
    }
  }, [loginError]);
 
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("sso_error")) {
      setError("Sign-in could not be completed. Try again or contact support.");
    }
  }, [location.search]);
 
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setRealmsLoading(true);
        setRealmsError(null);
        const list = await getTbiamRealms();
        if (cancelled) return;
        setRealms(Array.isArray(list) ? list : []);
        if (list && list.length > 0) {
          setSelectedRealm(String(list[0]));
        }
      } catch (e) {
        if (!cancelled) {
          setRealmsError(
            "Could not load realms — you can still sign in with SSO using the realm below (default: master)."
          );
          setRealms([]);
        }
      } finally {
        if (!cancelled) setRealmsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!useLdap) {
      setLdapProviders([]);
      setSelectedLdapProvider("");
      setLdapProvidersError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLdapProvidersLoading(true);
        setLdapProvidersError(null);
        const data = await getLdapProviders();
        if (cancelled) return;
        const providers = Array.isArray(data?.providers) ? data.providers : [];
        setLdapProviders(providers);
        if (providers.length > 0) {
          setSelectedLdapProvider(String(providers[0].id || providers[0].value || ""));
        } else {
          setSelectedLdapProvider("");
          setLdapProvidersError("No Active Directory providers are configured.");
        }
      } catch (e) {
        if (!cancelled) {
          setLdapProviders([]);
          setSelectedLdapProvider("");
          setLdapProvidersError("Could not load Active Directory providers.");
        }
      } finally {
        if (!cancelled) setLdapProvidersLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [useLdap]);

  // Handle input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === "username") {
      setLoginValue(value);
    } else if (name === "password") {
      setPasswordValue(value);
    } else if (name === "captchaInput") {
      setInputCaptcha(value);
    }
    else if (name === 'totpValue') {
      setTotpValue(value);
    }
  };
 
  // Refresh captcha
  const refreshCaptcha = () => {
    setCaptchaValue(generateCaptcha());
    setInputCaptcha("");
  };
 
  // Handle login submission (traditional)
  const openCybersioMfaEnrollment = async (mfaToken) => {
    setCybersioMfaMode("enroll");
    setCybersioMfaToken(mfaToken);
    setCybersioMfaError("");
    setCybersioMfaOtp("");
    try {
      const res = await mfaFetchEnrollment(mfaToken);
      setCybersioMfaQr(res.data?.qrCode || "");
    } catch (error) {
      setCybersioMfaError(
        error?.response?.data?.message || "Failed to load MFA enrollment"
      );
    }
  };
 
  const openCybersioMfaVerify = (mfaToken) => {
    setCybersioMfaMode("verify");
    setCybersioMfaToken(mfaToken);
    setCybersioMfaError("");
    setCybersioMfaOtp("");
    setCybersioMfaQr("");
  };
 
  const completeCybersioMfa = async () => {
    if (!cybersioMfaToken || cybersioMfaOtp.length !== 6) return;
    setCybersioMfaError("");
    setIsLoginLoading(true);
    try {
      const verifyMfa =
        cybersioMfaMode === "enroll" ? mfaVerifyEnrollment : mfaVerifyLogin;
      const res = await verifyMfa(cybersioMfaToken, cybersioMfaOtp);
      applyCyberSioLoginSession(res.data);
      setCybersioMfaMode(null);
      setCybersioMfaToken("");
      setCybersioMfaOtp("");
      setIsLoginLoading(false);
      // navigate("/siem/dashboard");
    } catch (error) {
      const errorCode = error?.response?.data?.code;
      const errorMessage =
        error?.response?.data?.message || "Invalid authentication code";
 
      if (errorCode === "MFA_CHALLENGE_EXPIRED") {
        setCybersioMfaError(
          "MFA session expired. Please sign in again with your password."
        );
        setCybersioMfaMode(null);
        setCybersioMfaToken("");
        setCybersioMfaQr("");
        setCybersioMfaOtp("");
      } else {
        setCybersioMfaError(errorMessage);
        setCybersioMfaOtp("");
      }
      setIsLoginLoading(false);
    }
  };

  const handleLogin = async () => {
    if (useLdap && !selectedLdapProvider) {
      setError("Select an Active Directory provider to continue.");
      return;
    }
    try {
      console.log(hideQr)
      await login(
        loginValue,
        passwordValue,
        navigate,
        setIsLoginLoading,
        setError,
        captchaValue.answer,
        inputCaptcha,
        localIP,
        setErrorMessage,
        hideQr ? totpValue : undefined,
        useLdap,
        useLdap ? selectedLdapProvider : undefined
      );
 
    } catch (error) {
      if (error?.message === "MFA_REQUIRED" && error?.mfa) {
        setIsLoginLoading(false);
        if (error.mfa.mfaEnrollmentRequired) {
          await openCybersioMfaEnrollment(error.mfa.mfaToken);
          return;
        }
        if (error.mfa.mfaRequired) {
          await openCybersioMfaVerify(error.mfa.mfaToken);
          return;
        }
      }
 
      console.error("Login error:", error);
 
      const errData = error?.response?.data?.data;
      console.log(errData)
      if (
        errData?.translatableMessage?.key === "TOTP.INFO_ENROLL_REQUIRED"
      ) {
        console.log(errData?.translatableMessage?.key)
        const totpInfo = errData.expected?.[0];
        setShowTotpModal(true);
        setTotpData(totpInfo);
        return;
      }
      else if (errData?.translatableMessage?.key === "TOTP.INFO_CODE_REQUIRED") {
        setHideQr(true)
        setIsLoginLoading(false);
      }
 
      setError("Login failed. Please try again.");
      setIsLoginLoading(false);
    }
  };
 
  const handleVerifyTotp = async () => {
    try {
      setTotpError("");
 
 
      await login(
        loginValue,
        passwordValue,
        navigate,
        setIsLoginLoading,
        setError,
        captchaValue.answer,
        inputCaptcha,
        localIP,
        setErrorMessage,
        totpCode,
        useLdap,
        useLdap ? selectedLdapProvider : undefined
      );
 
      setShowTotpModal(false);
      setHideQr(false);
 
    } catch (err) {
      setTotpError("Invalid authentication code");
    }
  };
 
 
  const handleTbiamSsoLogin = async () => {
    if (!selectedRealm) {
      setError("Select a realm to continue with SSO.");
      return;
    }
    try {
      setIsSsoLoading(true);
      setError(null);
      try {
        localStorage.setItem("tbiam_realm", String(selectedRealm).trim());
      } catch (storageError) {
        console.error("Failed to persist selected realm:", storageError);
      }
      // redirect_uri comes from microfrontends.json (SSO_OAUTH_REDIRECT_URI / IAM_REDIRECT_URI) via shared authIntegration — do not use process.env here (not defined in all browser bundles).
      const authUrl = await getTbiamAuthUrl(selectedRealm, undefined);
      window.location.href = authUrl;
    } catch (error) {
      console.error("TB IAM SSO redirect error:", error);
      setError("SSO login failed. Please try again.");
      setIsSsoLoading(false);
    }
  };

  const isFormDisabled = isLoginLoading || isSsoLoading;
  const disabledFieldClass =
    "disabled:cursor-not-allowed disabled:bg-gray-800/40 disabled:text-gray-500 disabled:border-gray-700";

  return (
    <>
      <div
        className="min-h-screen flex items-center justify-center p-2 bg-cover bg-center bg-no-repeat relative"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundColor: "#00272c", // Fallback color
          // zoom: 0.8
        }}
      >
        {/* Optional overlay for better readability */}
        <div className="absolute inset-0 bg-opacity-10 pointer-events-none" />
 
        <div className="w-full max-w-sm relative z-10">
          <div className="bg-gray-900 bg-opacity-95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-700 overflow-hidden transition-all">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-500 to-blue-700 px-2 py-2 text-center">
              <div className="flex justify-center mb-2">
                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center">
                  <img src={tb_logo} alt="Logo" className="w-6 h-6 mr-2" />
                </div>
              </div>
              <h1 className="text-xl font-bold text-white mb-1">CyberSIO</h1>
              <p className="text-blue-100 text-sm">
                Build Together | Build Smarter
              </p>
            </div>
 
            {/* Removed login type toggle: SSO button will trigger ROPC */}
 
            {/* Form */}
            <div className="px-7 py-4">
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
              >
                {/* Login with AD toggle */}
                <div className="flex items-center justify-between rounded-lg border border-gray-700 bg-gray-800/50 px-3 py-2">
                  <label
                    htmlFor="login-with-ad"
                    className="text-sm font-medium text-gray-200 cursor-pointer select-none"
                  >
                    Login with Active Directory
                  </label>
                  <button
                    id="login-with-ad"
                    type="button"
                    role="switch"
                    aria-checked={useLdap}
                    disabled={isFormDisabled}
                    onClick={() => setUseLdap((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900 disabled:cursor-not-allowed disabled:opacity-50 ${
                      useLdap ? "bg-blue-600" : "bg-gray-600"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${
                        useLdap ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {useLdap && (
                  <div className="space-y-2">
                    <label
                      htmlFor="ldap-provider"
                      className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                    >
                      AD Provider
                      <span className="text-red-400 ml-1">*</span>
                    </label>
                    {ldapProvidersLoading ? (
                      <div className="w-full rounded-lg border border-gray-600 bg-gray-800/50 px-3 py-2 text-sm text-gray-400">
                        Loading providers…
                      </div>
                    ) : ldapProviders.length > 0 ? (
                      <select
                        id="ldap-provider"
                        name="ldapProvider"
                        value={selectedLdapProvider}
                        onChange={(e) => setSelectedLdapProvider(e.target.value)}
                        disabled={isFormDisabled}
                        required
                        className={`w-full rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-sm text-gray-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${disabledFieldClass}`}
                      >
                        {ldapProviders.map((provider) => {
                          const providerId = String(provider.id || provider.value);
                          const providerLabel = provider.label || provider.name || providerId;
                          return (
                            <option key={providerId} value={providerId}>
                              {providerLabel}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <div className="w-full rounded-lg border border-gray-600 bg-gray-800/50 px-3 py-2 text-sm text-gray-400">
                        No providers available
                      </div>
                    )}
                    {ldapProvidersError && (
                      <p className="text-xs text-amber-400">{ldapProvidersError}</p>
                    )}
                  </div>
                )}

                {/* Username Field */}
                <div className="space-y-2">
                  <label
                    htmlFor="login-username"
                    className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                  >
                    Username
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
                    id="login-username"
                    name="username"
                    type="text"
                    placeholder="Enter your username"
                    value={loginValue}
                    onChange={handleInputChange}
                    required
                    icon={PersonIcon}
                    size="sm"
                    autoComplete="username"
                    disabled={isFormDisabled}
                    className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                  />
                </div>
 
                {/* Password Field */}
                <div className="space-y-2">
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                  >
                    Password
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
                    id="login-password"
                    name="password"
                    placeholder="Enter your password"
                    value={passwordValue}
                    onChange={handleInputChange}
                    required
                    icon={LockClosedIcon}
                    size="sm"
                    showPasswordToggle
                    showPassword={showPassword}
                    onTogglePassword={() => setShowPassword(!showPassword)}
                    autoComplete="current-password"
                    disabled={isFormDisabled}
                    className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                  />
                </div>
 
                {/* Captcha Field */}
                <div className="space-y-2">
                  <label
                    htmlFor="login-captcha"
                    className="block text-sm font-medium text-gray-200"
                  >
                    Security Verification
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    <div
                      className={`flex-1 rounded-lg border px-3 py-2 font-mono text-base font-bold text-center ${
                        isFormDisabled
                          ? "bg-gray-800/40 border-gray-700 text-gray-500"
                          : "bg-gray-800 border-gray-600 text-gray-200"
                      }`}
                    >
                      {captchaValue.question} = ?
                    </div>
                    <button
                      type="button"
                      onClick={refreshCaptcha}
                      disabled={isFormDisabled}
                      className="p-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors disabled:cursor-not-allowed disabled:text-gray-600 disabled:hover:bg-transparent"
                      title="Refresh captcha"
                    >
                      <ReloadIcon className="w-5 h-5" />
                    </button>
                  </div>
                  <FormInput
                    id="login-captcha"
                    name="captchaInput"
                    type="text"
                    placeholder="Enter the answer"
                    value={inputCaptcha}
                    onChange={handleInputChange}
                    required
                    size="sm"
                    disabled={isFormDisabled}
                    className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                  />
                  {
                    hideQr && <>
                      <label className="block text-sm font-medium text-gray-200">
                        Multi Factor Code
                        <span className="text-red-400 ml-1">*</span>
                      </label>
                      <FormInput
                        name="totpValue"
                        type="number"
                        placeholder="Enter the totpvalue"
                        value={totpValue}
                        onWheel={(e) => {
                          e.preventDefault();
                          e.target.blur();
                        }}
                        onChange={handleInputChange}
                        required
                        size="sm"
                        disabled={isFormDisabled}
                        className="disabled:!bg-gray-800/40 disabled:!text-gray-500 disabled:!border-gray-700 disabled:!opacity-100 disabled:cursor-not-allowed"
                      />
                    </>
                  }
                </div>
 
                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={
                    isLoginLoading ||
                    isSsoLoading ||
                    loginValue.length === 0 ||
                    passwordValue.length === 0 ||
                    inputCaptcha.length === 0 ||
                    (useLdap && !selectedLdapProvider)
                  }
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed min-h-[40px] text-sm"
                >
                  {isLoginLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      Signing in...
                    </div>
                  ) : (
                    "Sign In"
                  )}
                </button>
 
                {/* {!isPam && */}
                  <>
                    {/* Divider and SSO Button (ROPC) */}
 
                    <div className="relative my-6">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-gray-600"></div>
                      </div>
                      <div className="relative flex justify-center text-sm">
                        <span className="px-2 bg-gray-900 text-gray-400">
                          Or continue with
                        </span>
                      </div>
                    </div>

                <div className="space-y-2">
                  <label
                    htmlFor="tbiam-sso-realm"
                    className="block text-sm font-medium text-gray-200 dark:text-gray-300"
                  >
                    Realm
                  </label>
                  {realmsLoading ? (
                    <div className="w-full rounded-lg border border-gray-600 bg-gray-800/50 px-3 py-2 text-sm text-gray-400">
                      Loading realms…
                    </div>
                  ) : realms.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <select
                        id="tbiam-sso-realm"
                        name="realm"
                        value={selectedRealm}
                        onChange={(e) => setSelectedRealm(e.target.value)}
                        disabled={isFormDisabled}
                        className={`w-full rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-sm text-gray-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${disabledFieldClass}`}
                      >
                        {realms.map((r) => (
                          <option key={String(r)} value={String(r)}>
                            {String(r)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isFormDisabled}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-600 bg-gray-800/80 text-blue-300 hover:text-blue-200 hover:border-blue-500 transition-colors disabled:cursor-not-allowed disabled:text-gray-600 disabled:border-gray-700 disabled:hover:border-gray-700 disabled:hover:text-gray-600"
                        title="Select your organization/department before continuing with SSO."
                        aria-label="Help: Select your organization realm before continuing with SSO."
                      >
                        <InfoCircledIcon className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        id="tbiam-sso-realm"
                        name="realm"
                        type="text"
                        value={selectedRealm}
                        onChange={(e) => setSelectedRealm(e.target.value)}
                        disabled={isFormDisabled}
                        placeholder="e.g. master"
                        autoComplete="off"
                        className={`w-full rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-sm text-gray-100 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 ${disabledFieldClass}`}
                      />
                      <button
                        type="button"
                        disabled={isFormDisabled}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-600 bg-gray-800/80 text-blue-300 hover:text-blue-200 hover:border-blue-500 transition-colors disabled:cursor-not-allowed disabled:text-gray-600 disabled:border-gray-700 disabled:hover:border-gray-700 disabled:hover:text-gray-600"
                        title="Enter your organization realm before continuing with SSO."
                        aria-label="Help: Enter your organization realm before continuing with SSO."
                      >
                        <InfoCircledIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <p className="text-xs text-gray-400">
                    Use your organization realm for SSO access.
                  </p>
                  {realmsError && (
                    <p className="text-xs text-amber-400">{realmsError}</p>
                  )}
                </div>
 
                <button
                  type="button"
                  onClick={handleTbiamSsoLogin}
                  disabled={isLoginLoading || isSsoLoading || !String(selectedRealm).trim()}
                  className="w-full border border-blue-500/80 bg-transparent hover:bg-blue-600/20 text-blue-100 font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900 disabled:cursor-not-allowed disabled:border-gray-700 disabled:text-gray-500 disabled:hover:bg-transparent min-h-[40px] text-sm relative z-20"
                >
                  {isSsoLoading ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <span className="inline-block h-4 w-4 border-2 border-blue-300 border-t-transparent rounded-full animate-spin" />
                      Redirecting…
                    </span>
                  ) : (
                    "Login with SSO"
                  )}
                </button>
                  </>
                {/* } */}
              </form>
            </div>
          </div>
 
          {/* Footer */}
          {/* <div className="text-center mt-4">
            <p className="text-xs text-gray-500">
              © {new Date().getFullYear()}, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
          </div> */}
          <Footer />
        </div>
      </div>
      {showTotpModal && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-[400px] text-center">
 
            <h2 className="text-lg text-black font-semibold mb-2">
              Multi-factor authentication enabled
            </h2>
 
            <>
              <p className="text-sm text-gray-600 mb-4">
                Scan the QR code using Authenticator App
              </p>
 
              <img
                src={totpData.qrCode}
                alt="QR Code"
                className="mx-auto mb-4 w-48 h-48"
              />
            </>
 
 
            {/* INPUT */}
            <input
              type="text"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="Enter 6-digit code"
              className="w-full border p-2 rounded mb-2 text-center text-black"
            />
 
            {totpError && (
              <p className="text-red-500 text-sm mb-2">{totpError}</p>
            )}
 
            {/* BUTTONS */}
            <div className="flex gap-2">
              <button
                onClick={() => { setShowTotpModal(false); setTotpCode("") }}
                className="flex-1 bg-gray-400 text-white py-2 rounded"
              >
                Cancel
              </button>
 
              <button
                onClick={handleVerifyTotp}
                disabled={totpCode.length !== 6}
                className="flex-1 bg-blue-600 text-white py-2 rounded"
              >
                Continue
              </button>
            </div>
 
          </div>
        </div>
      )}
      {cybersioMfaMode && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-[400px] text-center">
            <h2 className="text-lg text-black font-semibold mb-2">
              {cybersioMfaMode === "enroll"
                ? "Set up CyberSIO MFA"
                : "CyberSIO MFA verification"}
            </h2>
            {cybersioMfaQr && cybersioMfaMode === "enroll" && (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  Scan this QR code with Google Authenticator, Authy, or Microsoft Authenticator.
                </p>
                <img
                  src={cybersioMfaQr}
                  alt="MFA QR Code"
                  className="mx-auto mb-4 w-48 h-48"
                />
              </>
            )}
            {!cybersioMfaQr && cybersioMfaMode === "verify" && (
              <p className="text-sm text-gray-600 mb-4">
                Enter the 6-digit code from your authenticator app.
              </p>
            )}
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={cybersioMfaOtp}
              onChange={(e) => setCybersioMfaOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter 6-digit code"
              className="w-full border p-2 rounded mb-2 text-center text-black"
            />
            {cybersioMfaError && (
              <p className="text-red-500 text-sm mb-2">{cybersioMfaError}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCybersioMfaMode(null);
                  setCybersioMfaToken("");
                  setCybersioMfaOtp("");
                  setCybersioMfaQr("");
                }}
                className="flex-1 bg-gray-400 text-white py-2 rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={completeCybersioMfa}
                disabled={cybersioMfaOtp.length !== 6 || isLoginLoading}
                className="flex-1 bg-blue-600 text-white py-2 rounded disabled:opacity-50"
              >
                {isLoginLoading ? "Verifying..." : "Continue"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* <Footer /> */}
    </>
  );
}
 
export default Login;
 
 