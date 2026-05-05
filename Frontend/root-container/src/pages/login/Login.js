import React, { useEffect, useState } from "react";
import { ReloadIcon, LockClosedIcon, PersonIcon } from "@radix-ui/react-icons";
import {
  generateCaptcha,
  tb_logo,
  FormInput,
  useSharedUser,
  SSOLoginButton,
} from "@tb/cybersio-platform-shared";
import loginBg from "../../../public/login_bg2.png";

function Login(props) {
  const { login, loginROPC } = useSharedUser();
  const [captchaValue, setCaptchaValue] = useState(generateCaptcha());
  const [inputCaptcha, setInputCaptcha] = useState("");
  const [isLoading, setIsLoading] = useState(false);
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
      console.log('✅ Local IP:', local)



    } catch (error) {
      console.log(error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    detectIPs()
  }, [])



  useEffect(() => {
    if (loginError) {
      setCaptchaValue(generateCaptcha());
    }
  }, [loginError]);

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
  const handleLogin = async () => {
    try {
      console.log(hideQr)
      await login(
        loginValue,
        passwordValue,
        props.history,
        setIsLoading,
        setError,
        captchaValue.answer,
        inputCaptcha,
        localIP,
        setErrorMessage,
      hideQr ? totpValue : undefined
      );

    } catch (error) {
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
        setIsLoading(false);
      }

      setError("Login failed. Please try again.");
      setIsLoading(false);
    }
  };

  const handleVerifyTotp = async () => {
    try {
      setTotpError("");


      await login(
        loginValue,
        passwordValue,
        props.history,
        setIsLoading,
        setError,
        captchaValue.answer,
        inputCaptcha,
        localIP,
        setErrorMessage,
        totpCode // 👈 IMPORTANT
      );

      setShowTotpModal(false);
      setHideQr(false);

    } catch (err) {
      setTotpError("Invalid authentication code");
    }
  };


  // Handle ROPC submission via SSO button
  const handleRopcLogin = async () => {
    try {
      await loginROPC(
        loginValue,
        passwordValue,
        props.history,
        setIsLoading,
        setError
      );
    } catch (error) {
      console.error("ROPC login error:", error);
      setError("SSO login failed. Please try again.");
      setIsLoading(false);
    }
  };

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
        <div className="absolute inset-0 bg-opacity-10"></div>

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
              <form className="space-y-4">
                {/* Username Field */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-200 dark:text-gray-300">
                    Username
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
                    name="username"
                    type="text"
                    placeholder="Enter your username"
                    value={loginValue}
                    onChange={handleInputChange}
                    required
                    icon={PersonIcon}
                    size="sm"
                    autoComplete="username"
                  />
                </div>

                {/* Password Field */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-200 dark:text-gray-300">
                    Password
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <FormInput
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
                  />
                </div>

                {/* Captcha Field */}
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-200">
                    Security Verification
                    <span className="text-red-400 ml-1">*</span>
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex-1 bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 font-mono text-base font-bold text-gray-200 text-center">
                      {captchaValue.question} = ?
                    </div>
                    <button
                      type="button"
                      onClick={refreshCaptcha}
                      className="p-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors"
                      title="Refresh captcha"
                    >
                      <ReloadIcon className="w-5 h-5" />
                    </button>
                  </div>
                  <FormInput
                    name="captchaInput"
                    type="text"
                    placeholder="Enter the answer"
                    value={inputCaptcha}
                    onChange={handleInputChange}
                    required
                    size="sm"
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
                      />
                    </>
                  }
                </div>

                {/* Submit Button */}
                <button
                  type="button"
                  disabled={
                    isLoading ||
                    loginValue.length === 0 ||
                    passwordValue.length === 0 ||
                    inputCaptcha.length === 0
                  }
                  onClick={handleLogin}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-2 px-3 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed min-h-[40px] text-sm"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      Signing in...
                    </div>
                  ) : (
                    "Sign In"
                  )}
                </button>

                {!isPam &&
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


                    {/* SSO Login Button triggers ROPC */}
                    <SSOLoginButton onClick={handleRopcLogin} />
                  </>
                }

              </form>
            </div>
          </div>

          {/* Footer */}
          <div className="text-center mt-4">
            <p className="text-xs text-gray-500">
              © 2025, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
          </div>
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
      {/* <Footer /> */}
    </>
  );
}

export default Login;
