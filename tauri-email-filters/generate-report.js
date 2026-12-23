import fs from 'fs';
import path from 'path';

// Decodes XML entities
function decodeXml(str) {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// Custom conditions formatting rule to match Google's standard layout
function formatCondition(val) {
  if (!val) return "";
  // If it contains spaces, dots, dashes, brackets, @, or quotes, wrap in parentheses
  if (/[.\-@\[\]"\s]/.test(val)) {
    return `(${val})`;
  }
  return val;
}

function formatActions(properties) {
  const actionParts = [];
  if (properties.label) {
    actionParts.push(`Apply label "${properties.label}"`);
  }
  if (properties.shouldArchive === "true") {
    actionParts.push("Skip the Inbox (Archive)");
  }
  if (properties.shouldMarkAsRead === "true") {
    actionParts.push("Mark as read");
  }
  if (properties.shouldNeverMarkAsImportant === "true") {
    actionParts.push("Never mark as important");
  }
  if (properties.shouldTrash === "true") {
    actionParts.push("Delete it (Trash)");
  }
  if (properties.forwardTo) {
    actionParts.push(`Forward to ${properties.forwardTo}`);
  }
  if (properties.shouldNeverSpam === "true") {
    actionParts.push("Never send to Spam");
  }
  if (properties.shouldAlwaysMarkAsImportant === "true") {
    actionParts.push("Always mark as important");
  }
  if (properties.shouldStar === "true") {
    actionParts.push("Star it");
  }
  return actionParts.length > 0 ? actionParts.join(", ") : "(none)";
}

try {
  const xmlArg = process.argv[2];
  const xmlPath = xmlArg
    ? xmlArg
    : (fs.existsSync('mailFilters.xml')
      ? 'mailFilters.xml'
      : (fs.existsSync('src-tauri/mailFilters.xml')
        ? 'src-tauri/mailFilters.xml'
        : (fs.existsSync('mailFiltersFog.xml') ? 'mailFiltersFog.xml' : 'mailFilters.xml')));

  const content = fs.readFileSync(xmlPath, 'utf-8');
  
  let report = "# The following filters are applied to all incoming mail:\n\n";
  
  // Extract all <entry> blocks
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  let filterNum = 1;
  const filterBlocks = [];
  
  while ((match = entryRegex.exec(content)) !== null) {
    const entryBlock = match[1];
    
    // Parse properties inside this entry
    const propRegex = /<apps:property\s+name='([^']+)'\s+value='([^']*)'\s*\/>/g;
    let propMatch;
    const properties = {};
    
    while ((propMatch = propRegex.exec(entryBlock)) !== null) {
      const name = propMatch[1];
      const val = decodeXml(propMatch[2]);
      properties[name] = val;
    }
    
    // Format Matches line
    const matchParts = [];
    if (properties.from) {
      matchParts.push(`from:${formatCondition(properties.from)}`);
    }
    if (properties.to) {
      matchParts.push(`to:${formatCondition(properties.to)}`);
    }
    if (properties.subject) {
      matchParts.push(`subject:${formatCondition(properties.subject)}`);
    }
    if (properties.hasTheWord) {
      matchParts.push(`has:${formatCondition(properties.hasTheWord)}`);
    }
    if (properties.doesNotHaveTheWord) {
      matchParts.push(`-${formatCondition(properties.doesNotHaveTheWord)}`);
    }
    
    const matchesStr = matchParts.length > 0 ? matchParts.join(" ") : "(none)";
    const actionsStr = formatActions(properties);

    filterBlocks.push(
      `### Filter #${filterNum}\n\nMatches: ${matchesStr}\n\nActions: ${actionsStr}`
    );
    filterNum++;
  }
  
  report += filterBlocks.join("\n\n") + (filterBlocks.length > 0 ? "\n" : "");

  const baseName = path.basename(xmlPath, path.extname(xmlPath));
  const reportFileName = `${baseName}.md`;

  fs.writeFileSync(reportFileName, report, 'utf-8');
  console.log(`Successfully generated ${reportFileName}!`);
} catch (e) {
  console.error("Error generating report:", e);
}
