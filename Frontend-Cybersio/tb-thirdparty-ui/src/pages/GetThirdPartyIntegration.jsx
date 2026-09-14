import { Card } from "@tb/cybersio-platform-shared";
import { Trash2, FileEdit as EditIcon } from "lucide-react";

const IntegrationCard = ({
  name,
  url,
  onEdit = () => {},
  onDelete = () => {},
}) => {
  return (
    <Card
      className="
        p-5 rounded-2xl h-full transition-all duration-200
        theme-bg-secondary theme-border-secondary theme-shadow
        hover:theme-shadow-lg hover:border theme-border-primary/40
      "
    >
      <div className="flex justify-between items-start mb-3">
        <div className="w-[75%]">
          <h3
            className="text-lg font-semibold theme-text-primary truncate"
            title={name}
          >
            {name}
          </h3>

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={url}
            className="
              mt-1 inline-block
              text-sm text-blue-500 hover:text-blue-400
              underline underline-offset-2
              break-all
            "
          >
            {url}
          </a>
        </div>

        <div className="w-[25%] flex justify-end gap-3 opacity-70 hover:opacity-100 transition">
          <EditIcon
            size={18}
            className="cursor-pointer text-blue-500 hover:text-blue-400"
            title="Edit"
            onClick={onEdit}
          />
          <Trash2
            size={18}
            className="cursor-pointer text-red-500 hover:text-red-400"
            title="Delete"
            onClick={onDelete}
          
          />
        </div>
      </div>
    </Card>
  );
};

export default IntegrationCard;
