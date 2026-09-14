// import { useState } from "react";
// import FormInput from "./FormInput";
// export default function KeyValuePairsInput({
//     label = "",
//     pairs = [],
//     onChange,
//     keyLabel = "Key",
//     valueLabel = "Value",
//     required = false,
// }) {
//     const [keyInput, setKeyInput] = useState("");
//     const [valueInput, setValueInput] = useState("");

//     const handleAdd = () => {
//         if (!keyInput.trim()) return;

//         const updated = [
//             ...pairs,
//             { key: keyInput.trim(), value: valueInput.trim() },
//         ];

//         onChange(updated);
//         setKeyInput("");
//         setValueInput("");
//     };

//     const handleRemove = (index) => {
//         const updated = pairs.filter((_, i) => i !== index);
//         onChange(updated);
//     };

//     return (
//         <div className="flex flex-col gap-3">
//             <label className="text-sm font-medium">{label}{required && " *"}</label>

//             {/* Input Row */}
//             <div className="flex gap-2 items-end">
//                 <div className="flex-1">
//                     <FormInput
//                         size="sm"
//                         label={keyLabel}
//                         value={keyInput}
//                         onChange={(e) => setKeyInput(e.target.value)}
//                     />
//                 </div>

//                 <div className="flex-1">
//                     <FormInput
//                         size="sm"
//                         label={valueLabel}
//                         value={valueInput}
//                         onChange={(e) => setValueInput(e.target.value)}
//                     />
//                 </div>

//                 <button
//                     type="button"
//                     onClick={handleAdd}
//                     className="h-9 px-3 text-sm rounded bg-blue-600 text-white hover:bg-blue-700"
//                 >
//                     Add
//                 </button>
//             </div>

//             {/* List */}
//             {pairs.length > 0 && (
//                 <div className="flex flex-col gap-2">
//                     {pairs.map((pair, index) => (
//                         <div
//                             key={index}
//                             className="flex items-center justify-between rounded px-3 py-2 text-sm
//                    theme-bg-tertiary theme-text-primary theme-border-primary border"
//                         >
//                             <span>
//                                 <strong className="theme-text-primary">{pair.key}</strong>
//                                 <span className="theme-text-secondary">: {pair.value}</span>
//                             </span>

//                             <button
//                                 type="button"
//                                 onClick={() => handleRemove(index)}
//                                 className="theme-text-secondary hover:theme-text-primary"
//                             >
//                                 Remove
//                             </button>
//                         </div>
//                     ))}
//                 </div>
//             )}

//         </div>
//     );
// }
import { useState } from "react";
import FormInput from "./FormInput";

export default function KeyValuePairsInput({
    label = "",
    pairs = [],
    onChange,
    keyLabel = "Key",
    valueLabel = "Value",
    required = false,
    maxPairs,
}) {
    const [keyInput, setKeyInput] = useState("");
    const [valueInput, setValueInput] = useState("");
    const [editIndex, setEditIndex] = useState(null); // 🔥 track editing row
    const hasMaxPairs = Number.isInteger(maxPairs) && maxPairs > 0;
    const isAtMaxPairs = hasMaxPairs && pairs.length >= maxPairs;
    const isAddDisabled = !keyInput.trim() || (editIndex === null && isAtMaxPairs);

    const handleAddOrUpdate = () => {
        if (!keyInput.trim()) return;
        if (editIndex === null && isAtMaxPairs) return;

        let updated;

        if (editIndex !== null) {
            // ✏️ Update existing pair
            updated = pairs.map((pair, index) =>
                index === editIndex
                    ? { key: keyInput.trim(), value: valueInput.trim() }
                    : pair
            );
        } else {
            // ➕ Add new pair
            updated = [
                ...pairs,
                { key: keyInput.trim(), value: valueInput.trim() },
            ];
        }

        onChange(updated);
        setKeyInput("");
        setValueInput("");
        setEditIndex(null);
    };

    const handleEdit = (index) => {
        setKeyInput(pairs[index].key);
        setValueInput(pairs[index].value);
        setEditIndex(index);
    };

    const handleCancelEdit = () => {
        setKeyInput("");
        setValueInput("");
        setEditIndex(null);
    };

    const handleRemove = (index) => {
        const updated = pairs.filter((_, i) => i !== index);
        onChange(updated);

        // If deleting the one being edited
        if (editIndex === index) handleCancelEdit();
    };

    return (
        <div className="flex flex-col gap-3">
            <label className="text-sm font-medium">
                {label}{required && " *"}
            </label>

            {/* Input Row */}
            <div className="flex gap-2 items-end">
                <div className="flex-1">
                    <FormInput
                        size="sm"
                        label={keyLabel}
                        value={keyInput}
                        onChange={(e) => setKeyInput(e.target.value)}
                    />
                </div>

                <div className="flex-1">
                    <FormInput
                        size="sm"
                        label={valueLabel}
                        value={valueInput}
                        onChange={(e) => setValueInput(e.target.value)}
                    />
                </div>

                <button
                    type="button"
                    onClick={handleAddOrUpdate}
                    disabled={isAddDisabled}
                    className={`h-9 px-3 text-sm rounded text-white ${editIndex !== null
                            ? "bg-green-600 hover:bg-green-700"
                            : "bg-blue-600 hover:bg-blue-700"
                        } ${isAddDisabled ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                    {editIndex !== null ? "Update" : "Add"}
                </button>

                {editIndex !== null && (
                    <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="h-9 px-3 text-sm rounded border theme-border-primary theme-text-secondary hover:theme-text-primary"
                    >
                        Cancel
                    </button>
                )}
            </div>

            {/* List */}
            {pairs.length > 0 && (
                <div className="flex flex-col gap-2">
                    {pairs.map((pair, index) => (
                        <div
                            key={index}
                            className="flex items-center justify-between rounded px-3 py-2 text-sm
                            theme-bg-tertiary theme-text-primary theme-border-primary border"
                        >
                            <span>
                                <strong>{pair.key}</strong>
                                <span className="theme-text-secondary">: {pair.value}</span>
                            </span>

                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => handleEdit(index)}
                                    className="text-blue-500 hover:text-blue-700"
                                >
                                    Edit
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleRemove(index)}
                                    className="theme-text-secondary hover:theme-text-primary"
                                >
                                    Remove
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {hasMaxPairs && (
                <p className="text-xs theme-text-secondary">
                    {pairs.length}/{maxPairs} pairs
                </p>
            )}
        </div>
    );
}

