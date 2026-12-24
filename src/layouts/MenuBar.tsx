import { Button, Separator } from "../components/ui";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { type Theme } from "../hooks/useTheme";
import { useCommands } from "../commands/CommandContext";
import { commands, type CommandId } from "../commands/registry";

type Props = {
    theme: Theme;
    setTheme: (theme: Theme) => void;
    sidebarVisible: boolean;
};

type Menu =
    | "File"
    | "Edit"
    | "View"
    | "Database"
    | "Tools"
    | "Window"
    | "Help";

const menus: Menu[] = [
    "File",
    "Edit",
    "View",
    "Database",
    "Tools",
    "Window",
    "Help",
];

export default function MenuBar({ sidebarVisible }: Props) {
    const [active, setActive] = useState<Menu | null>(null);

    const ref = useRef<HTMLElement>(null);

    const { enabled, execute: run } = useCommands();

    useEffect(() => {
        const outside = (event: PointerEvent) => {
            if (!ref.current?.contains(event.target as Node)) {
                setActive(null);
            }
        };

        const escape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setActive(null);
            }
        };

        document.addEventListener("pointerdown", outside);
        document.addEventListener("keydown", escape);

        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("keydown", escape);
        };
    }, []);

    const execute = (action: () => void) => {
        setActive(null);
        action();
    };

    const item = (id: CommandId, checked = false) => {
        const command = commands.find((c) => c.id === id);

        if (!command) {
            return null;
        }

        return (
            <Button
                variant="ghost"
                disabled={!enabled(id)}
                onClick={() =>
                    execute(() => {
                        void run(id);
                    })
                }
            >
                <span>
                    {checked && <Check size={14} />}
                </span>

                {command.label}

                <kbd>{command.shortcut}</kbd>
            </Button>
        );
    };

    return (
        <nav
            ref={ref}
            className="menu-bar relative z-10 flex h-7 shrink-0 items-center border-b border-solid border-border bg-card px-1"
            aria-label="Application menu"
        >
            {menus.map((menu) => (
                <div
                    key={menu}
                    className="menu-anchor relative"
                >
                    <button
                        type="button"
                        className="menu-trigger"
                        style={{
                            background: "transparent",
                            boxShadow: "none",
                            border: "none",
                            borderRadius: 0,
                            height: "26px",
                            padding: "0 12px",
                            color: "var(--app-foreground)",
                        }}
                        aria-expanded={active === menu}
                        aria-haspopup="true"
                        onPointerEnter={() => {
                            if (active !== null) {
                                setActive(menu);
                            }
                        }}
                        onClick={() => {
                            setActive((current) =>
                                current === menu ? null : menu
                            );
                        }}
                    >
                        {menu}
                    </button>

                    {active === menu && (
                        <div className="menu-dropdown">
                            {menu === "File" ? (
                                <>
                                    {item("connection.new")}
                                    {item("query.new")}

                                    <Separator className="my-1" />

                                    {item("window.exit")}
                                </>
                            ) : menu === "Edit" ? (
                                <Button variant="ghost" disabled>
                                    <span />
                                    Undo
                                </Button>
                            ) : menu === "View" ? (
                                <>
                                    {item(
                                        "view.sidebar",
                                        sidebarVisible
                                    )}

                                    {item("command.palette")}
                                    {item("view.appearance")}
                                </>
                            ) : menu === "Database" ? (
                                <>
                                    {item("database.refresh")}
                                    {item("database.backup")}
                                    {item("database.restore")}
                                </>
                            ) : menu === "Tools" ? (
                                <>
                                    {item("data.import")}
                                    {item("data.export")}
                                    {item("query.history")}
                                    {item("query.saved")}
                                </>
                            ) : menu === "Window" ? (
                                <>
                                    {item("query.new")}
                                    {item("tab.close")}
                                    {item("tab.closeOthers")}
                                    {item("tab.closeAll")}
                                    {item("tab.next")}

                                    <Separator className="my-1" />

                                    {item("window.minimize")}
                                    {item("window.maximize")}
                                </>
                            ) : menu === "Help" ? (
                                item("help.about")
                            ) : null}
                        </div>
                    )}
                </div>
            ))}
        </nav>
    );
}