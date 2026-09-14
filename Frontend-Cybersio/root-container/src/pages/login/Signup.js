import React from "react";
import { useNavigate } from "react-router-dom";
import { tb_logo, TOAST_ERROR_CONFIG, validatePassword, FormInput, useSharedUser, Footer } from "@tb/cybersio-platform-shared";
import { useForm } from "react-hook-form";
import Swal from "sweetalert2";
import loginBg from "../../../public/login_bg2.png";
import { PersonIcon, EnvelopeClosedIcon, LockClosedIcon } from "@radix-ui/react-icons";


function Signup(props) {
  const navigate = useNavigate();
  const { signUp } = useSharedUser();
  const {
    getValues,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm();

  const handleSignup = async (data) => {
    // if (
    //   localStorage.getItem('TBXMS_BACKEND_IP') === '' ||
    //   localStorage.getItem('TBXMS_BACKEND_IP') === undefined ||
    //   localStorage.getItem('TBXMS_BACKEND_IP') === null
    // ) {
    //   Swal.fire({ ...TOAST_ERROR_CONFIG, icon: "error", title: "Please set IP and Port by clickin on setting icon above", background: colorObject.varRed });
    //   return;
    // }
    const newData = {
      email: data?.user_email,
      username: data?.user_name,
      password: data?.password,
      status: 1,
      role: "user",
      //  contact: "",
    };

    try {
      await signUp(newData, navigate);
    } catch (error) {
      console.error('Signup error:', error);
      Swal.fire({
        ...TOAST_ERROR_CONFIG,
        icon: "error",
        title: "Signup failed. Please try again.",
      });
    }
  };

  return (
    <>
      <div
        className="min-h-screen flex items-center justify-center p-4 bg-cover bg-center bg-no-repeat relative"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundColor: '#00272c', // Fallback color
          zoom: 0.8
        }}
      >
        {/* Optional overlay for better readability */}
        <div className="absolute inset-0 bg-opacity-10"></div>

        <div className="w-full max-w-md relative z-10">
          <div className="bg-gray-900 bg-opacity-95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-700 overflow-hidden transition-all">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-500 to-blue-700 px-2 py-2 text-center">
              <div className="flex justify-center mb-4">
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center">
                  <img src={tb_logo} alt="Logo" className="w-8 h-8 mr-2" />
                </div>
              </div>
              <h1 className="text-2xl font-bold text-white mb-2">
                CyberSIO
              </h1>
              <p className="text-blue-100 text-sm">
                Build Together | Build Smarter
              </p>
            </div>

            {/* Form */}
            <div className="px-8 py-8">
              <form className="space-y-6" onSubmit={handleSubmit((data) => handleSignup(data))}>
                <FormInput
                  label="Username"
                  name="user_name"
                  type="text"
                  placeholder="Enter your username"
                  {...register("user_name", { required: "User name is required" })}
                  error={errors?.user_name?.message}
                  required
                  icon={PersonIcon}
                  size="md"
                  autoFocus
                />
                <FormInput
                  label="User Email"
                  name="user_email"
                  type="email"
                  placeholder="Enter your email"
                  {...register("user_email", {
                    required: "User email is required",
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,4}$/i,
                      message: 'Invalid email address',
                    },
                  })}
                  error={errors?.user_email?.message}
                  required
                  icon={EnvelopeClosedIcon}
                  size="md"
                />
                <FormInput
                  label="Password"
                  name="password"
                  type="password"
                  placeholder="Enter your password"
                  {...register("password", { required: "Password is required", validate: validatePassword })}
                  error={errors?.password?.message}
                  required
                  icon={LockClosedIcon}
                  size="md"
                />
                <FormInput
                  label="Confirm Password"
                  name="re_password"
                  type="password"
                  placeholder="Confirm your password"
                  {...register("re_password", {
                    required: "Re-password is required",
                    validate: (value) => value === getValues("password") || "The passwords do not match",
                  })}
                  error={errors?.re_password?.message}
                  required
                  icon={LockClosedIcon}
                  size="md"
                />
                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-4 px-4 rounded-lg transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 min-h-[52px] text-base"
                >
                  Create Account
                </button>
              </form>
              <div className="text-center mt-6">
                <button
                  onClick={() => navigate("/login")}
                  className="text-sm text-gray-400 hover:text-gray-200 transition-colors"
                >
                  Already have an account? Login
                </button>
              </div>
            </div>
          </div>

          {/* Footer */}
          {/* <div className="text-center mt-8">
            <p className="text-sm text-gray-500">
              © {new Date().getFullYear()}, TechBridge Consultancy Service LLP. All Rights Reserved.
            </p>
          </div> */}
          <Footer />
        </div>
      </div>
    </>
  );
}

export default Signup;
