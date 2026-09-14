import React, { useState } from "react";
import { TextField, Flex, Text, IconButton, Badge } from "@radix-ui/themes";
import { Cross2Icon } from "@radix-ui/react-icons";
// import { useDarkMode } from "../../context/DarkModeContext";

export const CustomTextField = (props) => {
    // const { theme } = useDarkMode();

    return (
        <TextField.Root
            size="2"
            variant="surface"
            style={{
                // backgroundColor: theme?.palette?.backgroundColor,
                // color: theme?.palette?.textColor,
                width: "100%",
            }}
        >
            <TextField.Slot>
                <input
                    placeholder={props?.placeholder || "Search"}
                    {...props}
                    style={{
                        // color: theme?.palette?.textColor,
                        width: "100%",
                        border: "none",
                        outline: "none",
                        background: "transparent",
                        padding: "8px 12px",
                        fontSize: "14px"
                    }}
                />
            </TextField.Slot>
        </TextField.Root>
    );
};

export const CustomMultipleSelectionField = React.forwardRef(
    (
        {
            label = "Multiple Values",
            id,
            placeholder = "Favorites",
            value = [],
            onChange,
            fullWidth = false,
            options = [],
            ...props
        },
        ref
    ) => {
        // const { theme } = useDarkMode();
        const [inputValue, setInputValue] = useState("");

        const handleSelect = (option) => {
            if (!value.includes(option)) {
                onChange?.([...value, option]);
            }
            setInputValue("");
        };

        const handleRemove = (item) => {
            onChange?.(value.filter((val) => val !== item));
        };

        const filteredOptions = options.filter(
            (opt) =>
                opt.toLowerCase().includes(inputValue.toLowerCase()) &&
                !value.includes(opt)
        );

        return (
            <Flex
                direction="column"
                gap="2"
                style={{ minWidth: "50%", width: fullWidth ? "100%" : undefined }}
            >
                <Text as="label" size="2">
                    {label}
                </Text>
                <TextField.Root
                    size="2"
                    variant="surface"
                    // style={{ backgroundColor: theme?.palette?.backgroundColor }}
                >
                    <TextField.Slot>
                        <input
                            placeholder={placeholder}
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && filteredOptions.length > 0) {
                                    handleSelect(filteredOptions[0]);
                                }
                            }}
                            ref={ref}
                            {...props}
                            style={{
                                width: "100%",
                                border: "none",
                                outline: "none",
                                background: "transparent",
                                padding: "8px 12px",
                                fontSize: "14px"
                            }}
                        />
                    </TextField.Slot>
                </TextField.Root>

                <Flex wrap="wrap" gap="1">
                    {value.map((val) => (
                        <Badge key={val} variant="soft" color="indigo">
                            {val}
                            <IconButton
                                size="1"
                                onClick={() => handleRemove(val)}
                                style={{ marginLeft: 4 }}
                            >
                                <Cross2Icon />
                            </IconButton>
                        </Badge>
                    ))}
                </Flex>

                {filteredOptions.length > 0 && (
                    <Flex direction="column" gap="1" mt="2">
                        {filteredOptions.map((opt) => (
                            <Text
                                key={opt}
                                size="2"
                                style={{
                                    cursor: "pointer",
                                    // color: theme?.palette?.textColor,
                                }}
                                onClick={() => handleSelect(opt)}
                            >
                                {opt}
                            </Text>
                        ))}
                    </Flex>
                )}
            </Flex>
        );
    }
);

CustomMultipleSelectionField.displayName = "CustomMultipleSelectionField";
