"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORIES,
  CATEGORY_META,
  CONDITION_META,
  CONDITIONS,
  type Category,
  type Condition,
} from "@/lib/categories";
import { convexErrorMessage } from "@/lib/convex-error";
import { cn } from "@/lib/utils";
import { CategoryTile } from "./CategoryTile";
import { ToolCard } from "./ToolCard";

const listingSchema = z.object({
  name: z.string().trim().min(3, "Use at least 3 characters.").max(60),
  category: z.enum(CATEGORIES),
  condition: z.enum(CONDITIONS),
  description: z.string().max(280),
});

type ListingValues = z.infer<typeof listingSchema>;

export function ListingForm({
  toolId,
  initial,
}: {
  toolId?: Id<"tools">;
  initial?: ListingValues;
}) {
  const router = useRouter();
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const form = useForm<ListingValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: initial ?? {
      name: "",
      category: "power_tools",
      condition: "good",
      description: "",
    },
  });

  const values = useWatch({ control: form.control });
  const preview = {
    id: (toolId ?? "preview") as Id<"tools">,
    name: values.name?.trim() || "Tool name",
    category: values.category ?? "other",
    condition: values.condition ?? "good",
    description: values.description ?? "",
    owner: { displayName: "You", isTrustedLender: false, isMe: true },
    availability: { state: "available" as const },
  };

  async function onSubmit(data: ListingValues) {
    try {
      if (toolId) {
        await update({ toolId, ...data });
        toast.success("Changes saved");
      } else {
        await create(data);
        toast.success(`Listed. ${data.name.trim()} is on the board.`);
      }
      router.push("/lending");
    } catch (error) {
      toast.error(convexErrorMessage(error));
    }
  }

  return (
    <div className="grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_360px]">
      <form
        className="rounded-[20px] bg-surface p-5 min-[744px]:rounded-3xl min-[744px]:p-7"
        onSubmit={form.handleSubmit(onSubmit)}
      >
        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-[550]" htmlFor="tool-name">
            Name
          </label>
          <Input
            id="tool-name"
            maxLength={60}
            placeholder="e.g. Cordless drill"
            className="h-11 rounded-[14px] px-3"
            {...form.register("name")}
          />
          <p className="mt-1.5 text-[13px] text-muted">
            What would a neighbor search for?
          </p>
          {form.formState.errors.name ? (
            <p className="mt-1 text-[13px] text-bad">
              {form.formState.errors.name.message}
            </p>
          ) : null}
        </div>

        <div className="mb-5">
          <p className="mb-1.5 text-sm font-[550]" id="cat-label">
            Category
          </p>
          <div
            className="grid grid-cols-4 gap-2 min-[744px]:gap-2.5"
            role="group"
            aria-labelledby="cat-label"
          >
            {CATEGORIES.map((category) => {
              const pressed = values.category === category;
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={pressed}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-2xl border px-1 py-3 text-center text-[12.5px] font-[550]",
                    pressed ? "border-ink bg-sunken" : "border-line bg-surface",
                  )}
                  onClick={() =>
                    form.setValue("category", category as Category, {
                      shouldDirty: true,
                    })
                  }
                >
                  <CategoryTile category={category} size="sm" />
                  {CATEGORY_META[category].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-5">
          <p className="mb-1.5 text-sm font-[550]" id="cond-label">
            Condition
          </p>
          <div
            className="grid grid-cols-2 gap-1 rounded-2xl bg-sunken p-1 min-[744px]:grid-cols-4"
            role="group"
            aria-labelledby="cond-label"
          >
            {CONDITIONS.map((condition) => {
              const pressed = values.condition === condition;
              return (
                <button
                  key={condition}
                  type="button"
                  aria-pressed={pressed}
                  className={cn(
                    "rounded-xl px-1.5 py-2.5 text-sm font-[550]",
                    pressed && "bg-surface shadow-[0_1px_3px_rgba(11,11,12,.1)]",
                  )}
                  onClick={() =>
                    form.setValue("condition", condition as Condition, {
                      shouldDirty: true,
                    })
                  }
                >
                  {CONDITION_META[condition].label}
                  <small className="mt-0.5 block text-[11.5px] font-[450] text-muted">
                    {CONDITION_META[condition].hint}
                  </small>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-2">
          <label className="mb-1.5 block text-sm font-[550]" htmlFor="tool-desc">
            Short description
          </label>
          <Textarea
            id="tool-desc"
            maxLength={280}
            placeholder="What's included, anything to know before borrowing"
            className="min-h-[96px] rounded-[14px] px-3"
            {...form.register("description")}
          />
          <p className="mt-1 text-right text-[13px] text-muted">
            {(values.description ?? "").length}/280
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-2.5">
          <Button
            type="submit"
            className="h-[52px] rounded-full px-6"
            disabled={form.formState.isSubmitting}
          >
            {toolId ? "Save changes" : "List tool"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-[52px] rounded-full px-6"
            onClick={() => router.push("/lending")}
          >
            Cancel
          </Button>
        </div>
      </form>

      <aside className="hidden min-[1180px]:block">
        <p className="mb-2.5 ml-1 text-[13px] font-[550] text-muted">
          How neighbors will see it
        </p>
        <ToolCard tool={preview} onOpen={() => undefined} />
      </aside>
    </div>
  );
}
