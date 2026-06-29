import { useState, useMemo, useCallback, useEffect } from "react";
import { useParams, Link, useLocation } from "wouter";
import { format } from "date-fns";
import { 
  useGetWebhook, 
  useListMessages, 
  useDeleteMessage, 
  useClearMessages,
  useDeleteWebhook,
  getGetWebhookQueryKey,
  getListMessagesQueryKey,
  getListWebhooksQueryKey,
  getGetStatsSummaryQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { 
  Copy, 
  Trash2, 
  ArrowLeft, 
  Globe, 
  Clock, 
  ShieldAlert, 
  CheckCircle2,
  Terminal,
  Activity,
  ChevronDown,
  ChevronUp,
  Settings,
  MoreVertical,
  Send
} from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Message } from "@workspace/api-client-react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

// --- Components ---

function MethodBadge({ method }: { method: string }) {
  const methodColors: Record<string, string> = {
    GET: "bg-blue-500/10 text-blue-500 border-blue-500/20 hover:bg-blue-500/20",
    POST: "bg-green-500/10 text-green-500 border-green-500/20 hover:bg-green-500/20",
    PUT: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20 hover:bg-yellow-500/20",
    PATCH: "bg-orange-500/10 text-orange-500 border-orange-500/20 hover:bg-orange-500/20",
    DELETE: "bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20",
    OPTIONS: "bg-purple-500/10 text-purple-500 border-purple-500/20 hover:bg-purple-500/20",
    HEAD: "bg-gray-500/10 text-gray-500 border-gray-500/20 hover:bg-gray-500/20",
  };

  const colorClass = methodColors[method.toUpperCase()] || "bg-muted text-muted-foreground border-border";

  return (
    <Badge variant="outline" className={`font-mono font-bold tracking-wider ${colorClass}`}>
      {method.toUpperCase()}
    </Badge>
  );
}

function CodeBlock({ code, language = "json" }: { code: string, language?: string }) {
  return (
    <div className="relative group rounded-md overflow-hidden bg-zinc-950 border border-zinc-800">
      <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button 
          variant="ghost" 
          size="icon" 
          className="h-6 w-6 text-zinc-400 hover:text-white hover:bg-zinc-800"
          onClick={(e) => {
            e.stopPropagation();
            navigator.clipboard.writeText(code);
            toast.success("Copied to clipboard");
          }}
        >
          <Copy className="h-3 w-3" />
        </Button>
      </div>
      <pre className="p-4 text-xs font-mono text-zinc-300 overflow-x-auto">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function TestSenderPanel({ receiveUrl, onSent }: { receiveUrl: string, onSent: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [method, setMethod] = useState("POST");
  const [contentType, setContentType] = useState("application/json");
  const [body, setBody] = useState('{\n  "event": "test",\n  "data": {}\n}');
  const [isSending, setIsSending] = useState(false);

  const handleSend = async () => {
    setIsSending(true);
    try {
      const headers: Record<string, string> = {};
      if (contentType !== "none") {
        headers["Content-Type"] = contentType;
      }

      const options: RequestInit = {
        method,
        headers,
      };

      if (method !== "GET" && method !== "HEAD" && contentType !== "none") {
        options.body = body;
      }

      const res = await fetch(receiveUrl, options);
      if (res.ok) {
        let msgId = "";
        try {
          const data = await res.json();
          msgId = data.id || data.messageId || "";
        } catch(e) {}
        
        if (msgId) {
          toast.success(`Test request sent (ID: ${msgId})`);
        } else {
          toast.success("Test request sent");
        }
        onSent();
      } else {
        toast.error(`Failed to send test request: ${res.status}`);
      }
    } catch (e) {
      toast.error("Failed to send test request");
    } finally {
      setIsSending(false);
    }
  };

  const showBody = method !== "GET" && method !== "HEAD" && contentType !== "none";

  return (
    <Card className="border-primary/20 bg-zinc-950 overflow-hidden">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-zinc-900/50 transition-colors">
            <div className="flex items-center gap-2 text-primary">
              <Send className="h-4 w-4" />
              <h3 className="font-semibold text-sm font-mono tracking-tight">Send Test Request</h3>
            </div>
            {isOpen ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </div>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="p-4 pt-0 border-t border-zinc-800 space-y-4">
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Method</label>
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger className="font-mono text-sm bg-zinc-950 border-zinc-800">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GET">GET</SelectItem>
                    <SelectItem value="POST">POST</SelectItem>
                    <SelectItem value="PUT">PUT</SelectItem>
                    <SelectItem value="PATCH">PATCH</SelectItem>
                    <SelectItem value="DELETE">DELETE</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Content-Type</label>
                <Select value={contentType} onValueChange={setContentType}>
                  <SelectTrigger className="font-mono text-sm bg-zinc-950 border-zinc-800">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="application/json">application/json</SelectItem>
                    <SelectItem value="text/plain">text/plain</SelectItem>
                    <SelectItem value="application/x-www-form-urlencoded">application/x-www-form-urlencoded</SelectItem>
                    <SelectItem value="none">none</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {showBody && (
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Body</label>
                <Textarea 
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="font-mono text-xs bg-zinc-950 border-zinc-800 min-h-[120px] text-zinc-300"
                />
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button onClick={handleSend} disabled={isSending} className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90">
                <Send className="h-4 w-4" />
                {isSending ? "Sending..." : "Send"}
              </Button>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

function MessageRow({ 
  message, 
  onDelete 
}: { 
  message: Message; 
  onDelete: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const formattedBody = useMemo(() => {
    if (!message.body) return null;
    if (message.contentType?.includes("application/json")) {
      try {
        const parsed = JSON.parse(message.body);
        return JSON.stringify(parsed, null, 2);
      } catch (e) {
        return message.body;
      }
    }
    return message.body;
  }, [message.body, message.contentType]);

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDeleting(true);
    onDelete(message.id);
  };

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className={`border rounded-lg overflow-hidden transition-all duration-200 ${isOpen ? 'shadow-md border-primary/30 ring-1 ring-primary/10' : 'hover:border-primary/30 bg-card hover:bg-accent/5'}`}
      data-testid={`message-row-${message.id}`}
    >
      <div className="flex items-center">
        <CollapsibleTrigger asChild>
          <button className="flex-1 flex items-center gap-4 p-4 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:bg-accent/10">
            <div className="w-20 shrink-0">
              <MethodBadge method={message.method} />
            </div>
            
            <div className="flex-1 min-w-0 flex items-center gap-4">
              <div className="hidden md:flex flex-col text-xs text-muted-foreground min-w-[140px]">
                <span className="font-mono">{format(new Date(message.receivedAt), "MMM d, HH:mm:ss")}</span>
              </div>
              
              <div className="flex-1 truncate font-mono text-sm text-foreground/80">
                {message.sourceIp && (
                  <span className="inline-flex items-center gap-1.5 mr-4 text-xs">
                    <Globe className="h-3 w-3 opacity-50" />
                    {message.sourceIp}
                  </span>
                )}
                <span className="opacity-50 text-xs">Content-Type: </span>
                <span className="text-xs">{message.contentType || "none"}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-muted-foreground">
              {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </div>
          </button>
        </CollapsibleTrigger>
        
        <div className="pr-4 py-4 flex items-center">
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 -ml-2"
            onClick={handleDelete}
            disabled={isDeleting}
            data-testid={`button-delete-message-${message.id}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <CollapsibleContent>
        <div className="px-4 pb-4 pt-0 border-t border-border/50 bg-muted/10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
            {/* Headers Column */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Settings className="h-3 w-3" />
                Headers
              </h4>
              <div className="rounded-md border bg-card overflow-hidden">
                <table className="w-full text-xs font-mono text-left">
                  <tbody className="divide-y divide-border/50">
                    {Object.entries(message.headers).map(([key, value]) => (
                      <tr key={key} className="hover:bg-muted/50 transition-colors">
                        <td className="py-2 px-3 align-top font-semibold w-1/3 truncate text-foreground/70" title={key}>
                          {key}
                        </td>
                        <td className="py-2 px-3 align-top text-muted-foreground break-all">
                          {String(value ?? "")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Body Column */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Terminal className="h-3 w-3" />
                Body
              </h4>
              {formattedBody ? (
                <CodeBlock 
                  code={formattedBody} 
                  language={message.contentType?.includes("json") ? "json" : "text"} 
                />
              ) : (
                <div className="h-full min-h-[100px] flex items-center justify-center border border-dashed rounded-md bg-muted/30 text-muted-foreground text-xs italic">
                  No body content
                </div>
              )}
            </div>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function WebhookDetail() {
  const params = useParams();
  const id = params.id as string;
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Queries
  const { data: webhook, isLoading: isWebhookLoading } = useGetWebhook(id, {
    query: {
      enabled: !!id,
      queryKey: getGetWebhookQueryKey(id),
    }
  });

  const { data: messages = [], isLoading: isMessagesLoading } = useListMessages(id, {
    query: {
      enabled: !!id,
      queryKey: getListMessagesQueryKey(id),
    }
  });

  // SSE Real-time Updates
  useEffect(() => {
    if (!id) return;
    
    const eventSource = new EventSource(`/api/webhooks/${id}/stream`);
    
    eventSource.onmessage = () => {
      toast.success("New request received", { duration: 2000 });
      queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(id) });
      queryClient.invalidateQueries({ queryKey: getGetWebhookQueryKey(id) });
    };

    return () => {
      eventSource.close();
    };
  }, [id, queryClient]);

  // Mutations
  const deleteMessage = useDeleteMessage({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getGetWebhookQueryKey(id) });
      },
      onError: () => toast.error("Failed to delete message")
    }
  });

  const clearMessages = useClearMessages({
    mutation: {
      onSuccess: () => {
        toast.success("Messages cleared");
        queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(id) });
        queryClient.invalidateQueries({ queryKey: getGetWebhookQueryKey(id) });
        setShowClearConfirm(false);
      },
      onError: () => toast.error("Failed to clear messages")
    }
  });

  const deleteWebhook = useDeleteWebhook({
    mutation: {
      onSuccess: () => {
        toast.success("Webhook deleted");
        queryClient.invalidateQueries({ queryKey: getListWebhooksQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetStatsSummaryQueryKey() });
        setLocation("/");
      },
      onError: () => toast.error("Failed to delete webhook")
    }
  });

  // Handlers
  const handleCopyUrl = useCallback(() => {
    if (!webhook) return;
    const url = `${window.location.origin}/api/receive/${webhook.token}`;
    navigator.clipboard.writeText(url);
    toast.success("Webhook URL copied to clipboard");
  }, [webhook]);

  const handleDeleteMessage = useCallback((messageId: string) => {
    deleteMessage.mutate({ id, messageId });
  }, [deleteMessage, id]);

  const handleClearAll = useCallback(() => {
    clearMessages.mutate({ id });
  }, [clearMessages, id]);

  const handleDeleteWebhook = useCallback(() => {
    deleteWebhook.mutate({ id });
  }, [deleteWebhook, id]);

  if (isWebhookLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-16 mb-6" />
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-1/3 mb-2" />
            <Skeleton className="h-4 w-1/4" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (!webhook) {
    return (
      <div className="text-center py-20 space-y-4">
        <ShieldAlert className="h-12 w-12 text-destructive mx-auto" />
        <h2 className="text-2xl font-bold">Webhook not found</h2>
        <p className="text-muted-foreground">The endpoint you're looking for doesn't exist or was deleted.</p>
        <Link href="/" className={buttonVariants()}>Back to Dashboard</Link>
      </div>
    );
  }

  const receiveUrl = `${window.location.origin}/api/receive/${webhook.token}`;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
            <Link href="/" title="Back to Dashboard">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight font-mono text-primary flex items-center gap-2">
              {webhook.name}
            </h1>
            {webhook.description && (
              <p className="text-muted-foreground text-sm mt-1">{webhook.description}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem 
                onClick={() => setShowDeleteConfirm(true)}
                className="text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Webhook
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* URL Card */}
      <Card className="border-primary/20 bg-card overflow-hidden">
        <div className="absolute top-0 left-0 w-1 h-full bg-primary" />
        <CardContent className="p-6">
          <label className="text-sm font-semibold mb-2 block uppercase tracking-wider text-muted-foreground">
            Webhook URL
          </label>
          <div className="flex gap-2">
            <div className="flex-1 flex items-center px-4 rounded-md border bg-muted/30 font-mono text-sm overflow-x-auto text-primary">
              <span className="whitespace-nowrap">{receiveUrl}</span>
            </div>
            <Button onClick={handleCopyUrl} className="shrink-0 gap-2" data-testid="button-copy-url">
              <Copy className="h-4 w-4" />
              <span className="hidden sm:inline">Copy</span>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Send POST, GET, PUT, or DELETE requests to this URL.
          </p>
        </CardContent>
      </Card>

      {/* Test Sender Panel */}
      <TestSenderPanel 
        receiveUrl={receiveUrl} 
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(id) });
        }} 
      />

      {/* Messages List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-semibold tracking-tight">Requests</h3>
            <Badge variant="secondary" className="font-mono">
              {messages.length}
            </Badge>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="relative flex h-2 w-2">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              Live
            </div>
          </div>
          
          <Button 
            variant="outline" 
            size="sm" 
            className="text-muted-foreground"
            onClick={() => setShowClearConfirm(true)}
            disabled={messages.length === 0}
            data-testid="button-clear-all"
          >
            Clear All
          </Button>
        </div>

        <div className="space-y-3">
          {isMessagesLoading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-lg" />
            ))
          ) : messages.length === 0 ? (
            <div className="py-12 border-2 border-dashed rounded-lg flex flex-col items-center justify-center text-center bg-muted/10">
              <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-4">
                <Activity className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold mb-2 text-foreground">Waiting for requests</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Make a request to your webhook URL above and it will appear here instantly.
              </p>
            </div>
          ) : (
            <div className="space-y-3 relative">
              {messages.map((message) => (
                <MessageRow 
                  key={message.id} 
                  message={message} 
                  onDelete={handleDeleteMessage}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialogs */}
      <AlertDialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all messages?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete all recorded requests for this webhook.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleClearAll}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={clearMessages.isPending}
            >
              Clear Messages
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Webhook?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the webhook "{webhook.name}" and all its messages. The URL will stop accepting requests.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteWebhook}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteWebhook.isPending}
            >
              Delete Webhook
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
