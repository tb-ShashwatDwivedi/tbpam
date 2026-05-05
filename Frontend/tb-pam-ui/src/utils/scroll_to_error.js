export const scrollToFirstError = (errors, fieldRefs) => {
    const firstField = Object.keys(errors)[0];
    const ref = fieldRefs[firstField];
  
    if (ref && ref.current) {
      ref.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  };